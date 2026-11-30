from secrets import compare_digest
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import (
  OAuth2AuthorizationCodeBearer,
  OAuth2PasswordBearer,
)
from jwt.exceptions import InvalidTokenError
from pydantic import EmailStr, ValidationError
from redis_fastapi import AsyncRedisDep
from sqlmodel import select

from app.core.config import get_settings
from app.core.security import hash_password
from app.dependences import SessionDep
from app.exceptions.credentials import (
  CredentialsException,
  FailedEmailVerificationException,
  InvalidVerificationCodeException,
)
from app.modules.auth.schema import TokenData
from app.modules.users.model import User
from app.modules.users.schema import (
  UserCreate,
  UserRegistrationResponse,
  UserResponse,
)
from app.modules.users.types import JoinMethod, Username
from app.utils.code_generator import generate_verification_code
from app.utils.email_send import send_verification_email

app_settings = get_settings()


def verification_code_key(user_id: int) -> str:
  return f"{app_settings.redis_prefix}email_verification:{user_id}"


#****************************| get user by email |****************************#
def get_user_by_email(email: EmailStr, session: SessionDep) -> User:
  statement = select(User).where(User.email == email)
  return session.exec(statement).first()

#****************************| get user by username |****************************#
def get_user_by_username(username: Username, session: SessionDep) -> User:
  statement = select(User).where(User.username == username)
  return session.exec(statement).first()

#****************************| check user existing |****************************#
def check_user_existing(user_create: UserCreate, session: SessionDep):
  # email check
  if get_user_by_email(user_create.email, session):
    raise HTTPException(
      status.HTTP_409_CONFLICT,
      detail=f"email: {user_create.email} already registered",
    )
  # username check
  if get_user_by_username(user_create.username, session):
    raise HTTPException(
      status.HTTP_409_CONFLICT,
      detail=f"username: {user_create.username} already registered",
    )


async def create_new_user(
  user_create: UserCreate,
  session: SessionDep,
  redis: AsyncRedisDep,
  join_by: JoinMethod = JoinMethod.PASSWORD_OAUTH,
) -> UserResponse:
  is_join_by_pass = join_by == JoinMethod.PASSWORD_OAUTH

  if is_join_by_pass:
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
  await redis.set(redis_key, verification_code, ex=ttl_seconds)
  session.commit()
  session.refresh(new_userdb)

  try:
    await send_verification_email(
      new_userdb.id, new_userdb.email, verification_code
    )
  except Exception as e:
    await redis.delete(redis_key)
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
  stored_code = await redis.get(redis_key)
  if stored_code is None:
    raise InvalidVerificationCodeException()

  stored_code_text = (
    stored_code.decode() if isinstance(stored_code, bytes) else stored_code
  )
  if not compare_digest(stored_code_text, code):
    raise InvalidVerificationCodeException()

  userdb = session.get(User, user_id)
  if userdb is None:
    raise InvalidVerificationCodeException()

  userdb.is_verified = True
  session.add(userdb)
  session.commit()
  await redis.delete(redis_key)


# ****************************| token |****************************#
oauth2_scheme = OAuth2PasswordBearer(
  tokenUrl="/api/v1/auth/token",
  scopes={"me": "Read information about the current user.", "items": "Read items."},
  auto_error=False
)

oauth2_scheme_google = OAuth2AuthorizationCodeBearer(
  authorizationUrl="https://google.com",
  tokenUrl="/api/v1/auth/google/callback",
  scheme_name="Google Login",
  auto_error=False,
)

#****************************| get current user |****************************#
def get_current_user(
  token: Annotated[str, Depends(oauth2_scheme)],
  session: SessionDep,
) -> UserResponse:
  try:
    token_data: TokenData
    pyload = jwt.decode(
      token, app_settings.secret_key.get_secret_value(), app_settings.algorithm
    )
    token_data = TokenData(username=pyload.get("sub"), scopes=pyload.get("scopes", []))
    if not token_data.username:
      raise CredentialsException()
  except (InvalidTokenError, ValidationError):
    raise CredentialsException()  # noqa: B904
  userdb = session.exec(
    select(User).where(User.username == token_data.username)
  ).first()
  if not userdb:
    raise CredentialsException()
  return userdb
