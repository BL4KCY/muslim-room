import logging
from typing import Annotated

from authlib.integrations.base_client.errors import MismatchingStateError, OAuthError
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from redis_fastapi import AsyncRedisDep
from sqlmodel import select

from app.core.oauth import oauth
from app.core.security import create_access_token, hash_password, verify_password
from app.dependences import SessionDep
from app.modules.auth.schema import Token
from app.modules.users.model import User
from app.modules.users.schema import UserCreate
from app.modules.users.service import create_new_user, get_user_by_email
from app.modules.users.types import JoinMethod

credentials_exception = HTTPException(
  status_code=status.HTTP_401_UNAUTHORIZED, detail="incorrect username or password"
)

logger = logging.getLogger("auth.oauth")


async def get_token(
  user_form: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep
) -> Token:
  # check if the user exists and may sign in with a password
  userdb = session.exec(select(User).where(User.username == user_form.username)).first()

  if userdb is None or not userdb.is_verified or not userdb.hashed_password:
    # Keep timing similar for unknown, unverified and passwordless accounts.
    verify_password("incorrect", hash_password("correct"))
    raise credentials_exception
  if not verify_password(user_form.password, userdb.hashed_password):
    raise credentials_exception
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
      username=None,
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

  # Give OAuth accounts a sub so they can authenticate like password accounts.
  userdb.username = f"user_{userdb.id}"
  session.add(userdb)
  session.commit()
  session.refresh(userdb)

  return Token(
    access_token=create_access_token(
      {"sub": userdb.username, "uid": userdb.id, "scopes": ["me"]},
    ),
    token_type="bearer",
  )
