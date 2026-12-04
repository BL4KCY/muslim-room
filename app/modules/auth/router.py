from typing import Annotated

from fastapi import APIRouter, Depends, Request
from redis_fastapi import AsyncRedisDep

from app.core.oauth import oauth
from app.core.rate_limit import make_rate_limit
from app.dependences import SessionDep
from app.modules.auth.schema import (
  ForgotPasswordRequest,
  ResetPasswordRequest,
  Token,
)
from app.modules.auth.service import (
  continue_with_google,
  get_token,
  request_password_reset,
  reset_password,
)
from app.modules.users.schema import UserRegistrationResponse
from app.modules.users.service import create_new_user

router = APIRouter(prefix="/auth", tags=["auth"])

login_rate_limit = make_rate_limit(5, 60)
register_rate_limit = make_rate_limit(5, 60)
forgot_password_rate_limit = make_rate_limit(5, 60)


@router.post(
  "/token",
  response_model=Token,
  dependencies=[Depends(login_rate_limit)],
  summary="Login with username or email",
)
async def login(token: Annotated[Token, Depends(get_token)]):
  return token


@router.post(
  "/register",
  response_model=UserRegistrationResponse,
  dependencies=[Depends(register_rate_limit)],
)
async def register(
  user_response: Annotated[UserRegistrationResponse, Depends(create_new_user)],
):
  return user_response


@router.get("/google")
async def google_auth(request: Request):
  redirect_uri = request.url_for("google_callback")
  return await oauth.google.authorize_redirect(request, redirect_uri)


@router.get("/google/callback", response_model=Token, include_in_schema=False)
async def google_callback(token: Annotated[Token, Depends(continue_with_google)]):
  return token


@router.post(
  "/forgot-password",
  dependencies=[Depends(forgot_password_rate_limit)],
  summary="Request password reset",
)
async def forgot_password(
  body: ForgotPasswordRequest, session: SessionDep, redis: AsyncRedisDep
):
  await request_password_reset(body, session, redis)
  return {"message": "If the account exists, a reset code was sent"}


@router.post(
  "/reset-password",
  dependencies=[Depends(forgot_password_rate_limit)],
  summary="Reset password with token",
)
async def reset_password_route(
  body: ResetPasswordRequest, session: SessionDep, redis: AsyncRedisDep
):
  await reset_password(body, session, redis)
  return {"message": "Password reset successfully"}
