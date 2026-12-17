from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from redis_fastapi import AsyncRedisDep

from app.core.config import get_settings
from app.core.cookie_auth import clear_auth_cookies, set_auth_cookies
from app.core.oauth import oauth
from app.core.rate_limit import make_rate_limit
from app.core.security import decode_access_token
from app.core.session_store import (
  InvalidSession,
  SessionReuseDetected,
  digest,
  refresh_key,
  revoke_session,
  revoke_user_sessions,
  rotate_refresh,
)
from app.dependences import SessionDep
from app.modules.auth.schema import (
  ForgotPasswordRequest,
  ResendVerificationRequest,
  ResetPasswordRequest,
  Token,
)
from app.modules.auth.service import (
  continue_with_google,
  get_token,
  issue_access_token,
  request_password_reset,
  reset_password,
)
from app.modules.users.model import User
from app.modules.users.schema import UserRegistrationResponse
from app.modules.users.service import (
  create_new_user,
  get_current_user,
  resend_verification_email,
)

router = APIRouter(prefix="/auth", tags=["auth"])
app_settings = get_settings()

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
  "/refresh",
  response_model=Token,
  dependencies=[Depends(forgot_password_rate_limit)],
  summary="Rotate refresh token",
)
async def refresh(
  request: Request,
  response: Response,
  session: SessionDep,
  redis: AsyncRedisDep,
):
  refresh_token = request.cookies.get(app_settings.refresh_cookie_name)
  if not refresh_token:
    raise HTTPException(status_code=401, detail="invalid credentials")
  try:
    sid, new_refresh, user_id, _family = await rotate_refresh(redis, refresh_token)
  except (InvalidSession, SessionReuseDetected):
    clear_auth_cookies(response)
    raise HTTPException(status_code=401, detail="invalid credentials") from None
  userdb = session.get(User, user_id)
  if userdb is None:
    clear_auth_cookies(response)
    raise HTTPException(status_code=401, detail="invalid credentials")
  token = issue_access_token(userdb, sid)
  set_auth_cookies(response, token.access_token, new_refresh)
  return token


@router.post("/logout", summary="Log out current browser")
async def logout(
  request: Request,
  response: Response,
  redis: AsyncRedisDep,
  current_user: Annotated[User, Depends(get_current_user)],
):
  sid = None
  refresh_token = request.cookies.get(app_settings.refresh_cookie_name)
  if refresh_token:
    raw = await redis.get(refresh_key(digest(refresh_token)))
    if raw is not None:
      sid = str(raw).split(":", 1)[0]
  if sid is None:
    access_token = request.cookies.get(app_settings.auth_cookie_name)
    if access_token:
      sid = decode_access_token(access_token).get("sid")
  if sid:
    await revoke_session(redis, sid)
  clear_auth_cookies(response)
  return {"message": "logged out"}


@router.post("/revoke-all", summary="Revoke all sessions for current user")
async def revoke_all(
  response: Response,
  redis: AsyncRedisDep,
  current_user: Annotated[User, Depends(get_current_user)],
):
  await revoke_user_sessions(redis, current_user.id)
  clear_auth_cookies(response)
  return {"message": "all sessions revoked"}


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


@router.get("/google/callback", include_in_schema=False)
async def google_callback(
  token: Annotated[Token, Depends(continue_with_google)], response: Response
):
  response.status_code = 307
  response.headers["Location"] = app_settings.google_post_login_redirect
  return response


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
  "/resend-verification",
  dependencies=[Depends(register_rate_limit)],
  summary="Resend verification code",
)
async def resend_verification(
  body: ResendVerificationRequest, session: SessionDep, redis: AsyncRedisDep
):
  await resend_verification_email(body.email, session, redis)
  return {"message": "If the account exists, a verification code was sent"}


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
