import logging
import re
from typing import Annotated

from authlib.integrations.base_client.errors import MismatchingStateError, OAuthError
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from redis_fastapi import AsyncRedisDep

from app.core.oauth import oauth
from app.core.security import create_access_token, hash_password, verify_password
from app.dependences import SessionDep
from app.modules.auth.schema import Token
from app.modules.users.model import User
from app.modules.users.schema import UserCreate
from app.modules.users.service import (
  create_new_user,
  get_user_by_email,
  get_user_by_username,
)
from app.modules.users.types import JoinMethod

credentials_exception = HTTPException(
  status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid credentials"
)
unverified_exception = HTTPException(
  status_code=status.HTTP_403_FORBIDDEN, detail="email not verified"
)

logger = logging.getLogger("auth.oauth")


def username_from_email(email: str, session: SessionDep) -> str:
  """Build an unused username matching the Username pattern from an email."""
  base = re.sub(r"[^a-zA-Z0-9_]", "_", email.split("@", 1)[0])[:20]
  if not base or not base[0].isalpha():
    base = f"u{base}"
  base = base.ljust(3, "_")

  candidate = base
  suffix = 1
  while get_user_by_username(candidate, session) is not None:
    text = str(suffix)
    candidate = f"{base[: 20 - len(text)]}{text}"
    suffix += 1
  return candidate


async def get_token(
  user_form: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep
) -> Token:
  # Accept either an email address or a username as the identifier.
  identifier = user_form.username
  if "@" in identifier:
    userdb = get_user_by_email(identifier, session)
  else:
    userdb = get_user_by_username(identifier, session)

  if userdb is None or not userdb.hashed_password:
    # Keep timing similar for unknown and passwordless accounts.
    verify_password("incorrect", hash_password("correct"))
    raise credentials_exception
  if not verify_password(user_form.password, userdb.hashed_password):
    raise credentials_exception
  if not userdb.is_verified:
    # Correct credentials, but the account still needs email verification.
    raise unverified_exception
  return Token(
    access_token=create_access_token(
      {"sub": userdb.username, "uid": userdb.id, "scopes": ["me"]},
    ),
    token_type="bearer",
  )


async def continue_with_google(
  request: Request, session: SessionDep, redis: AsyncRedisDep
) -> Token:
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
  fullname = (
    f"{google_user.get('given_name', '')} {google_user.get('family_name', '')}".strip()
  )

  # Never merge an external identity into an existing account by email alone.
  if get_user_by_email(email, session) is not None:
    raise HTTPException(
      status_code=status.HTTP_400_BAD_REQUEST,
      detail="Google sign-in could not be completed",
    )

  created_user = await create_new_user(
    user_create=UserCreate(
      username=username_from_email(email, session),
      email=email,
      password=None,
      fullname=fullname,
      picture_url=google_user.get("picture"),
    ),
    session=session,
    redis=redis,
    join_by=JoinMethod.GOOGLE_OAUTH,
  )
  if not isinstance(created_user, User):
    raise RuntimeError("Google sign-in did not return a user record")
  userdb = created_user

  return Token(
    access_token=create_access_token(
      {"sub": userdb.username, "uid": userdb.id, "scopes": ["me"]},
    ),
    token_type="bearer",
  )
