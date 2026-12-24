from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import compare_digest
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer, SecurityScopes
from jwt.exceptions import InvalidTokenError
from pydantic import EmailStr, ValidationError
from redis_fastapi import AsyncRedisDep
from sqlmodel import func, select

from app.core.config import get_settings
from app.core.rate_limit import limit_password_attempts, limit_user
from app.core.security import decode_access_token, hash_password, verify_password
from app.core.session_store import get_session, revoke_user_sessions
from app.dependences import SessionDep
from app.exceptions.credentials import (
  CredentialsException,
  FailedEmailVerificationException,
  InvalidVerificationCodeException,
)
from app.modules.auth.schema import TokenData
from app.modules.users.model import User
from app.modules.users.repository import (
  FREE_DOWNLOAD_LIMIT,
  lock_user,
  try_consume_download,
)
from app.modules.users.schema import (
  DownloadResponse,
  UserCreate,
  UserRegistrationResponse,
  UserResponse,
  UserUpdate,
)
from app.modules.users.types import JoinMethod, ProPlan, Username
from app.utils.code_generator import generate_verification_code
from app.utils.email_send import send_verification_email

app_settings = get_settings()

# None: no end date.
PRO_PLAN_DURATIONS = {
  ProPlan.MONTHLY: timedelta(days=30),
  ProPlan.YEARLY: timedelta(days=365),
  ProPlan.LIFETIME: None,
}


def verification_code_key(user_id: int) -> str:
  return f"{app_settings.redis_prefix}email_verification:{user_id}"


def verification_code_digest(code: str) -> str:
  return sha256(code.encode()).hexdigest()


# ****************************| get user by email |****************************#
def get_user_by_email(email: EmailStr, session: SessionDep) -> User:
  """Capital letters are ignored: Google and people may write them differently."""
  statement = select(User).where(func.lower(User.email) == func.lower(email))
  return session.exec(statement).first()


# ****************************| get user by username |****************************#
def get_user_by_username(username: Username, session: SessionDep) -> User:
  statement = select(User).where(User.username == username)
  return session.exec(statement).first()


# ****************************| check user existing |****************************#
def check_user_existing(user_create: UserCreate, session: SessionDep):
  # Same detail for both fields: don't reveal which one is taken.
  if get_user_by_email(user_create.email, session):
    raise HTTPException(
      status.HTTP_409_CONFLICT,
      detail="email or username already registered",
    )
  if get_user_by_username(user_create.username, session):
    raise HTTPException(
      status.HTTP_409_CONFLICT,
      detail="email or username already registered",
    )


async def create_new_user(
  user_create: UserCreate,
  session: SessionDep,
  redis: AsyncRedisDep,
  join_by: JoinMethod = JoinMethod.PASSWORD_OAUTH,
) -> UserResponse | UserRegistrationResponse | User:
  is_join_by_pass = join_by == JoinMethod.PASSWORD_OAUTH

  if is_join_by_pass:
    if not user_create.password:
      raise HTTPException(
        status.HTTP_422_UNPROCESSABLE_ENTITY, detail="password required"
      )
    check_user_existing(user_create, session)

  new_userdb = User(
    **user_create.model_dump(exclude={"password"}),
    hashed_password=hash_password(user_create.password) if is_join_by_pass else None,
    is_verified=not is_join_by_pass,
    join_method=join_by,
  )

  session.add(new_userdb)
  if not is_join_by_pass:
    session.commit()
    session.refresh(new_userdb)
    return new_userdb

  session.flush()
  if new_userdb.id is None:
    raise RuntimeError("The database did not assign an ID to the new user")

  verification_code = generate_verification_code()
  redis_key = verification_code_key(new_userdb.id)
  ttl_seconds = int(app_settings.verification_code_expiration_time.total_seconds())
  await redis.set(
    redis_key, verification_code_digest(verification_code), ex=ttl_seconds
  )
  session.commit()
  session.refresh(new_userdb)

  try:
    await send_verification_email(
      new_userdb.username, new_userdb.email, verification_code
    )
  except Exception as e:
    await redis.delete(redis_key)
    session.delete(new_userdb)
    session.commit()
    raise FailedEmailVerificationException(e)  # noqa: B904

  return UserRegistrationResponse(
    message="User registered successfully",
    email_sent=True,
    user_id=new_userdb.id,
  )


async def verify_email_code(
  user_id: int, code: str, session: SessionDep, redis: AsyncRedisDep
) -> None:
  redis_key = verification_code_key(user_id)
  stored_digest = await redis.get(redis_key)
  if stored_digest is None:
    raise InvalidVerificationCodeException()

  if isinstance(stored_digest, bytes):
    stored_digest = stored_digest.decode()
  if not compare_digest(stored_digest, verification_code_digest(code)):
    raise InvalidVerificationCodeException()

  userdb = session.get(User, user_id)
  if userdb is None:
    raise InvalidVerificationCodeException()

  userdb.is_verified = True
  session.add(userdb)
  session.commit()
  await redis.delete(redis_key)


async def resend_verification_email(
  email: EmailStr, session: SessionDep, redis: AsyncRedisDep
) -> None:
  userdb = get_user_by_email(email, session)
  if userdb is None or userdb.is_verified or not userdb.hashed_password:
    return

  redis_key = verification_code_key(userdb.id)
  if await redis.get(redis_key) is not None:
    return

  verification_code = generate_verification_code()
  ttl_seconds = int(app_settings.verification_code_expiration_time.total_seconds())
  await redis.set(
    redis_key, verification_code_digest(verification_code), ex=ttl_seconds
  )
  try:
    await send_verification_email(userdb.username, userdb.email, verification_code)
  except Exception:
    await redis.delete(redis_key)
    raise


def update_profile(user: User, body: UserUpdate, session: SessionDep) -> User:
  user.sqlmodel_update(
    {
      field: value
      for field, value in body.model_dump(exclude_unset=True).items()
      if value is not None or field == "picture_url"
    }
  )
  session.add(user)
  session.commit()
  session.refresh(user)
  return user


async def change_password(
  user: User,
  old_password: str,
  new_password: str,
  session: SessionDep,
  redis: AsyncRedisDep,
) -> None:
  attempts_key = f"ratelimit:password-change:{user.id}"
  await limit_password_attempts(redis, attempts_key)
  if not user.hashed_password or not verify_password(
    old_password, user.hashed_password
  ):
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="invalid credentials")
  await redis.delete(attempts_key)
  user.hashed_password = hash_password(new_password)
  session.add(user)
  session.commit()
  await revoke_user_sessions(redis, user.id)


def consume_download(user: User, session: SessionDep) -> DownloadResponse:
  count = try_consume_download(session, user.id)
  if count is None:
    raise HTTPException(
      status.HTTP_403_FORBIDDEN,
      detail=f"Free users are limited to {FREE_DOWNLOAD_LIMIT} downloads",
    )
  session.refresh(user)
  remaining = None if user.has_active_pro else max(FREE_DOWNLOAD_LIMIT - count, 0)
  return DownloadResponse(download_count=count, remaining=remaining)


def activate_pro(user: User, plan: ProPlan, session: SessionDep) -> User:
  """Simulated purchase (no payment). Renewing adds time to what is left."""
  lock_user(session, user)
  now = datetime.now(UTC)
  duration = PRO_PLAN_DURATIONS[plan]
  active = user.has_active_pro

  if active and user.pro_ends_at is None:
    if duration is not None:
      raise HTTPException(status.HTTP_409_CONFLICT, detail="already lifetime pro")
    return user

  if not active:
    user.pro_started_at = now
  if duration is None:
    user.pro_ends_at = None
  else:
    current_end = user.pro_ends_at if active else now
    if current_end.tzinfo is None:
      current_end = current_end.replace(tzinfo=UTC)
    user.pro_ends_at = current_end + duration
  user.is_pro = True
  session.add(user)
  session.commit()
  session.refresh(user)
  return user


def cancel_pro(user: User, session: SessionDep) -> User:
  user.is_pro = False
  user.pro_started_at = None
  user.pro_ends_at = None
  session.add(user)
  session.commit()
  session.refresh(user)
  return user


# ****************************| token |****************************#
oauth2_scheme = OAuth2PasswordBearer(
  tokenUrl="/api/v1/auth/token",
  scopes={"me": "Read information about the current user.", "items": "Read items."},
  auto_error=False,
)


# ****************************| get current user |****************************#
async def get_current_user(
  request: Request,
  token: Annotated[str, Depends(oauth2_scheme)],
  security_scopes: SecurityScopes,
  session: SessionDep,
  redis: AsyncRedisDep,
) -> User:
  token = token or request.cookies.get(app_settings.auth_cookie_name)
  if not token:
    raise CredentialsException()
  try:
    payload = decode_access_token(token)
    token_data = TokenData(
      username=payload.get("sub"), scopes=payload.get("scopes", [])
    )
    sid = payload.get("sid")
    if not token_data.username or not sid:
      raise CredentialsException()
    if not set(security_scopes.scopes).issubset(token_data.scopes):
      raise CredentialsException()
  except (InvalidTokenError, ValidationError):
    raise CredentialsException() from None

  userdb = session.exec(
    select(User).where(User.username == token_data.username)
  ).first()
  if not userdb:
    raise CredentialsException()
  active = await get_session(redis, sid)
  if active is None or active[0] != userdb.id:
    raise CredentialsException()
  # For the action log and for logout.
  request.state.user_id = userdb.id
  request.state.sid = sid
  await limit_user(redis, userdb.id)
  return userdb
