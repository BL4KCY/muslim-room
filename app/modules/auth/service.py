import logging
import re
import secrets
from base64 import urlsafe_b64encode
from hashlib import sha256
from typing import Annotated
from urllib.parse import quote, urlencode

from authlib.integrations.base_client.errors import MismatchingStateError, OAuthError
from fastapi import Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import TypeAdapter, ValidationError
from redis_fastapi import AsyncRedisDep

from app.core.action_log import log_action
from app.core.config import get_settings
from app.core.cookie_auth import set_auth_cookies
from app.core.oauth import oauth
from app.core.rate_limit import limit_password_attempts
from app.core.security import create_access_token, hash_password, verify_password
from app.core.session_store import (
  InvalidSession,
  SessionReuseDetected,
  create_session,
  digest,
  revoke_user_sessions,
  rotate_refresh,
)
from app.dependences import SessionDep
from app.modules.auth.schema import (
  ForgotPasswordRequest,
  GoogleExchangeRequest,
  MobileToken,
  RefreshRequest,
  ResetPasswordRequest,
  Token,
)
from app.modules.users.model import User
from app.modules.users.schema import UserCreate
from app.modules.users.service import (
  create_new_user,
  get_user_by_email,
  get_user_by_username,
)
from app.modules.users.types import FullName, JoinMethod
from app.utils.email_send import send_password_reset_email

credentials_exception = HTTPException(
  status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid credentials"
)
unverified_exception = HTTPException(
  status_code=status.HTTP_403_FORBIDDEN, detail="email not verified"
)

logger = logging.getLogger("auth.oauth")
app_settings = get_settings()

# The only app link that may receive a login code.
MOBILE_GOOGLE_REDIRECT = "quranroom://auth/google"
GOOGLE_CODE_SECONDS = 60
_full_name = TypeAdapter(FullName)


def issue_access_token(user: User, sid: str) -> Token:
  return Token(
    access_token=create_access_token(
      {
        "sub": user.username,
        "uid": user.id,
        "scopes": ["me"],
        "plan": "premium" if user.has_active_pro else "free",
        "sid": sid,
        "jti": secrets.token_urlsafe(16),
      },
    ),
    token_type="bearer",
  )


def username_from_email(email: str, session: SessionDep) -> str:
  """Build an unused username matching the Username pattern from an email."""
  base = re.sub(r"[^a-zA-Z0-9_]", "_", email.split("@", 1)[0])[:20]
  if not base or not base[0].isalpha():
    base = f"u{base}"[:20]
  base = base.ljust(3, "_")

  candidate = base
  suffix = 1
  while get_user_by_username(candidate, session) is not None:
    text = str(suffix)
    candidate = f"{base[: 20 - len(text)]}{text}"
    suffix += 1
  return candidate


async def check_login(
  user_form: Annotated[OAuth2PasswordRequestForm, Depends()],
  request: Request,
  session: SessionDep,
  redis: AsyncRedisDep,
) -> User:
  # Accept either an email address or a username as the identifier.
  identifier = user_form.username
  # Unknown accounts are limited too, so the limit does not reveal who exists.
  # Emails ignore capital letters, so changing them must not give more attempts.
  counted = identifier.lower() if "@" in identifier else identifier
  attempts_key = f"ratelimit:login:{digest(counted)}"
  await limit_password_attempts(redis, attempts_key)
  if "@" in identifier:
    userdb = get_user_by_email(identifier, session)
  else:
    userdb = get_user_by_username(identifier, session)

  if userdb is not None:
    request.state.user_id = userdb.id  # failed logins are logged with the account

  if userdb is None or not userdb.hashed_password:
    # Keep timing similar for unknown and passwordless accounts.
    verify_password("incorrect", hash_password("correct"))
    raise credentials_exception
  if not verify_password(user_form.password, userdb.hashed_password):
    raise credentials_exception
  await redis.delete(attempts_key)
  if not userdb.is_verified:
    # Correct credentials, but the account still needs email verification.
    raise unverified_exception
  return userdb


async def get_token(
  userdb: Annotated[User, Depends(check_login)],
  response: Response,
  redis: AsyncRedisDep,
) -> Token:
  sid, refresh_token = await create_session(redis, userdb.id)
  token = issue_access_token(userdb, sid)
  set_auth_cookies(response, token.access_token, refresh_token)
  return token


def mobile_token(user: User, sid: str, refresh_token: str) -> MobileToken:
  token = issue_access_token(user, sid)
  return MobileToken(**token.model_dump(), refresh_token=refresh_token)


async def get_mobile_token(
  userdb: Annotated[User, Depends(check_login)], redis: AsyncRedisDep
) -> MobileToken:
  sid, refresh_token = await create_session(redis, userdb.id)
  return mobile_token(userdb, sid, refresh_token)


async def renew_session(
  refresh_token: str, request: Request, session: SessionDep, redis: AsyncRedisDep
) -> tuple[User, str, str]:
  """Replace a refresh token; returns the user, session ID and new token."""
  try:
    sid, new_refresh, user_id, _family = await rotate_refresh(redis, refresh_token)
  except SessionReuseDetected:
    # A rotated token came back: likely theft. Its sessions are now revoked.
    log_action(
      "refresh_token_reuse", ip=request.client.host if request.client else None
    )
    raise credentials_exception from None
  except InvalidSession:
    raise credentials_exception from None
  userdb = session.get(User, user_id)
  if userdb is None:
    raise credentials_exception
  request.state.user_id = userdb.id
  return userdb, sid, new_refresh


async def renew_mobile_token(
  body: RefreshRequest, request: Request, session: SessionDep, redis: AsyncRedisDep
) -> MobileToken:
  return mobile_token(*await renew_session(body.refresh_token, request, session, redis))


def usable_full_name(*candidates: str) -> str:
  """The first candidate our name rule accepts: Google allows any name."""
  for candidate in candidates:
    try:
      return _full_name.validate_python(" ".join(candidate.split()))
    except ValidationError:
      continue
  return "New User"


async def google_sign_in(
  request: Request, session: SessionDep, redis: AsyncRedisDep
) -> User:
  """Finish the Google login and return its user, created if new."""
  try:
    google_token = await oauth.google.authorize_access_token(request)
  except MismatchingStateError:
    logger.warning("Google OAuth state mismatch")
    raise HTTPException(  # noqa: B904
      status_code=status.HTTP_400_BAD_REQUEST,
      detail=(
        "The Google login session is invalid or has expired. "
        "Please start the login process again."
      ),
    )
  except OAuthError as exc:
    logger.warning("Google OAuth failure: %s", type(exc).__name__)
    raise HTTPException(
      status_code=status.HTTP_400_BAD_REQUEST,
      detail="Google sign-in could not be completed",
    ) from None

  google_user = google_token.get("userinfo") or {}
  if google_user.get("email_verified") is not True or not google_user.get("email"):
    raise HTTPException(
      status_code=status.HTTP_400_BAD_REQUEST,
      detail="Google sign-in could not be completed",
    )

  email = google_user["email"]
  google_name = (
    f"{google_user.get('given_name') or ''} {google_user.get('family_name') or ''}"
  )

  # Returning Google user: sign in to the account with this verified email.
  # shortcut: email-only matching, upgrade to provider-identity linking later.
  userdb = get_user_by_email(email, session)
  if userdb is None:
    username = username_from_email(email, session)
    created_user = await create_new_user(
      user_create=UserCreate(
        username=username,
        email=email,
        password=None,
        fullname=usable_full_name(google_name, username),
        picture_url=google_user.get("picture"),
      ),
      session=session,
      redis=redis,
      join_by=JoinMethod.GOOGLE_OAUTH,
    )
    if not isinstance(created_user, User):
      raise RuntimeError("Google sign-in did not return a user record")
    userdb = created_user
  elif not userdb.is_verified:
    # Google proves who owns the email. Whoever signed up here never did, so their
    # password must not keep working.
    userdb.is_verified = True
    userdb.hashed_password = None
    session.add(userdb)
    session.commit()
    await revoke_user_sessions(redis, userdb.id)
  request.state.user_id = userdb.id  # for the action log
  return userdb


def mobile_google_link(**params: str) -> str:
  return f"{MOBILE_GOOGLE_REDIRECT}?{urlencode(params, quote_via=quote)}"


def google_code_key(code: str) -> str:
  return f"{app_settings.redis_prefix}google_login_code:{digest(code)}"


async def create_google_code(redis: AsyncRedisDep, user: User, challenge: str) -> str:
  """A short-lived code for the app link, useless without the app's secret.

  The token itself never goes in the link: another app on the phone could register
  the same link and read it.
  """
  code = secrets.token_urlsafe(32)
  await redis.set(
    google_code_key(code), f"{user.id}:{challenge}", ex=GOOGLE_CODE_SECONDS
  )
  return code


async def exchange_google_code(
  body: GoogleExchangeRequest,
  request: Request,
  session: SessionDep,
  redis: AsyncRedisDep,
) -> MobileToken:
  # getdel: a code works once, even if the secret is wrong.
  stored = await redis.getdel(google_code_key(body.code))
  if isinstance(stored, bytes):
    stored = stored.decode()
  user_id, _, challenge = (stored or "").partition(":")
  hashed = sha256(body.code_verifier.encode()).digest()
  sent_challenge = urlsafe_b64encode(hashed).decode().rstrip("=")
  user = None
  if stored and secrets.compare_digest(challenge, sent_challenge):
    user = session.get(User, int(user_id))
  if user is None:
    raise HTTPException(
      status.HTTP_400_BAD_REQUEST, detail="invalid or expired login code"
    )
  request.state.user_id = user.id
  sid, refresh_token = await create_session(redis, user.id)
  return mobile_token(user, sid, refresh_token)


def password_reset_key(token: str) -> str:
  digest = sha256(token.encode()).hexdigest()
  return f"{app_settings.redis_prefix}password_reset:{digest}"


def password_reset_active_key(user_id: int) -> str:
  return f"{app_settings.redis_prefix}password_reset_active:{user_id}"


async def request_password_reset(
  body: ForgotPasswordRequest, session: SessionDep, redis: AsyncRedisDep
) -> None:
  userdb = get_user_by_email(body.email, session)
  # Google accounts too: this is how they get a password.
  if userdb is None:
    return

  active_key = password_reset_active_key(userdb.id)
  if await redis.get(active_key) is not None:
    return

  token = secrets.token_urlsafe(32)
  ttl_seconds = int(app_settings.password_reset_expiration_time.total_seconds())
  await redis.set(password_reset_key(token), str(userdb.id), ex=ttl_seconds)
  await redis.set(active_key, "1", ex=ttl_seconds)
  try:
    await send_password_reset_email(userdb.username, userdb.email, token)
  except Exception:
    await redis.delete(active_key)
    await redis.delete(password_reset_key(token))
    raise


async def reset_password(
  body: ResetPasswordRequest, session: SessionDep, redis: AsyncRedisDep
) -> None:
  key = password_reset_key(body.token)
  user_id = await redis.getdel(key)
  if user_id is None:
    raise HTTPException(
      status.HTTP_400_BAD_REQUEST, detail="invalid or expired reset token"
    )
  if isinstance(user_id, bytes):
    user_id = user_id.decode()
  userdb = session.get(User, int(user_id))
  if userdb is None:
    raise HTTPException(
      status.HTTP_400_BAD_REQUEST, detail="invalid or expired reset token"
    )
  userdb.hashed_password = hash_password(body.new_password)
  session.add(userdb)
  session.commit()
  await revoke_user_sessions(redis, userdb.id)
