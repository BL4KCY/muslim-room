from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from redis_fastapi import AsyncRedisDep

from app.core.config import get_settings
from app.core.cookie_auth import clear_auth_cookies, set_auth_cookies
from app.core.oauth import oauth
from app.core.rate_limit import make_rate_limit
from app.core.session_store import (
  create_session,
  revoke_session,
  revoke_user_sessions,
)
from app.dependences import SessionDep
from app.modules.auth.schema import (
  ForgotPasswordRequest,
  MobileToken,
  ResendVerificationRequest,
  ResetPasswordRequest,
  Token,
)
from app.modules.auth.service import (
  MOBILE_GOOGLE_REDIRECT,
  create_google_code,
  exchange_google_code,
  get_mobile_token,
  get_token,
  google_sign_in,
  issue_access_token,
  mobile_google_link,
  renew_mobile_token,
  renew_session,
  request_password_reset,
  reset_password,
)
from app.modules.users.model import User
from app.modules.users.schema import UserCreate, UserRegistrationResponse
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
google_rate_limit = make_rate_limit(20, 60)
# Phones on one mobile network can share an IP address.
mobile_refresh_rate_limit = make_rate_limit(30, 60)
# Session key: set while a Google login started by the mobile app is running.
MOBILE_CHALLENGE = "google_mobile_challenge"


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
    userdb, sid, new_refresh = await renew_session(
      refresh_token, request, session, redis
    )
  except HTTPException:
    clear_auth_cookies(response)
    raise
  token = issue_access_token(userdb, sid)
  set_auth_cookies(response, token.access_token, new_refresh)
  return token


@router.post(
  "/mobile/token",
  response_model=MobileToken,
  dependencies=[Depends(login_rate_limit)],
  summary="Mobile app: login with username or email",
)
async def mobile_login(token: Annotated[MobileToken, Depends(get_mobile_token)]):
  return token


@router.post(
  "/mobile/refresh",
  response_model=MobileToken,
  dependencies=[Depends(mobile_refresh_rate_limit)],
  summary="Mobile app: swap a refresh token for new tokens",
)
async def mobile_refresh(token: Annotated[MobileToken, Depends(renew_mobile_token)]):
  """Each refresh token works once. Sending an old one ends the session."""
  return token


@router.post("/logout", summary="Log out current session")
async def logout(
  request: Request,
  response: Response,
  redis: AsyncRedisDep,
  current_user: Annotated[User, Depends(get_current_user)],
):
  # The session of the token that authenticated this request, cookie or Bearer.
  await revoke_session(redis, request.state.sid)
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
async def register(user_create: UserCreate, session: SessionDep, redis: AsyncRedisDep):
  # Called directly, not through Depends: that would expose `join_by` to clients,
  # who could then create accounts that skip the password and email check.
  return await create_new_user(user_create, session, redis)


@router.get("/google", dependencies=[Depends(google_rate_limit)])
async def google_auth(
  request: Request,
  redirect_to: str | None = None,
  code_challenge: Annotated[
    str | None, Query(pattern=r"^[A-Za-z0-9_-]{43}$", description="PKCE, S256")
  ] = None,
):
  """Website: no parameters. Mobile app: both, and it gets a code in its link."""
  # Also forgets a mobile login that was started here and never finished.
  request.session.pop(MOBILE_CHALLENGE, None)
  if redirect_to is not None or code_challenge is not None:
    if redirect_to != MOBILE_GOOGLE_REDIRECT or code_challenge is None:
      raise HTTPException(status_code=400, detail="invalid redirect_to")
    request.session[MOBILE_CHALLENGE] = code_challenge
  redirect_uri = request.url_for("google_callback")
  return await oauth.google.authorize_redirect(request, redirect_uri)


@router.get("/google/callback", include_in_schema=False)
async def google_callback(request: Request, session: SessionDep, redis: AsyncRedisDep):
  challenge = request.session.pop(MOBILE_CHALLENGE, None)
  try:
    user = await google_sign_in(request, session, redis)
  except HTTPException as exc:
    if challenge is None:
      raise
    return RedirectResponse(mobile_google_link(oauth_error=exc.detail), 303)
  if challenge is not None:
    code = await create_google_code(redis, user, challenge)
    return RedirectResponse(mobile_google_link(code=code), 303)

  sid, refresh_token = await create_session(redis, user.id)
  response = RedirectResponse(app_settings.google_post_login_redirect, 307)
  token = issue_access_token(user, sid)
  set_auth_cookies(response, token.access_token, refresh_token)
  return response


@router.post(
  "/google/exchange",
  response_model=MobileToken,
  dependencies=[Depends(google_rate_limit)],
  summary="Mobile app: swap a Google login code for a token",
)
async def google_exchange(token: Annotated[MobileToken, Depends(exchange_google_code)]):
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
