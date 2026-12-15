from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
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


@router.get("/google/success", summary="Google sign-in complete")
async def google_success():
  return HTMLResponse(
    "<!DOCTYPE html><html lang='en'><head><meta charset='UTF-8'>"
    "<meta name='viewport' content='width=device-width,initial-scale=1'>"
    "<title>Signed in</title></head>"
    "<body style='margin:0;padding:40px 16px;background:#f6f3ea;"
    "font-family:Georgia,serif;'>"
    "<div style='max-width:520px;margin:0 auto;background:#fffdf8;"
    "border:1px solid #d8c9a7;border-radius:14px;overflow:hidden;'>"
    "<div style='background:#163b2f;padding:24px;text-align:center;"
    "border-bottom:4px solid #c8a45d;color:#f7f2e7;font-size:22px;"
    "font-weight:bold;'>Muslim Room</div>"
    "<div style='padding:32px;color:#2f3b35;line-height:1.7;'>"
    "<h2 style='margin:0 0 12px 0;color:#163b2f;'>Signed in</h2>"
    "<p style='margin:0;'>Google sign-in complete. You can return to the app.</p>"
    "</div></div></body></html>"
  )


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


def _reset_page(token: str) -> str:
  safe = (
    token.replace("&", "&amp;")
    .replace("<", "&lt;")
    .replace(">", "&gt;")
    .replace('"', "&quot;")
  )
  html = """<!DOCTYPE html><html lang='en'><head><meta charset='UTF-8'>
<meta name='viewport' content='width=device-width,initial-scale=1'>
<title>Reset password</title></head>
<body style='margin:0;padding:40px 16px;background:#f6f3ea;font-family:Georgia,serif;'>
  <div style='max-width:520px;margin:0 auto;background:#fffdf8;
    border:1px solid #d8c9a7;border-radius:14px;overflow:hidden;'>
    <div style='background:#163b2f;padding:24px;text-align:center;
      border-bottom:4px solid #c8a45d;color:#f7f2e7;font-size:22px;font-weight:bold;'>
      Muslim Room</div>
    <div style='padding:32px;color:#2f3b35;line-height:1.7;'>
      <h2 style='margin:0 0 12px 0;color:#163b2f;'>Reset password</h2>
      <p style='margin:0 0 16px 0;'>Enter your new password.</p>
      <input id='token' type='hidden' value='__TOKEN__'>
      <label style='display:block;margin-bottom:6px;'>New password</label>
      <input id='password' type='password'
        style='width:100%;padding:10px;border:1px solid #d8c9a7;border-radius:8px;
        box-sizing:border-box;margin-bottom:14px;'>
      <button onclick='submitReset()'
        style='width:100%;padding:12px;background:#163b2f;color:#f7f2e7;
        border:0;border-radius:8px;font-size:15px;font-weight:bold;cursor:pointer;'>
        Reset password</button>
      <p id='msg' style='margin:14px 0 0 0;font-size:14px;'></p>
    </div>
  </div>
<script>
async function submitReset() {
  const msg = document.getElementById('msg');
  msg.textContent = 'Submitting...';
  const res = await fetch('/api/v1/auth/reset-password', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      token: document.getElementById('token').value,
      new_password: document.getElementById('password').value
    })
  });
  const data = await res.json().catch(() => ({}));
  msg.textContent = res.ok
    ? (data.message || 'Password reset successfully')
    : (data.detail || 'Reset failed');
  msg.style.color = res.ok ? '#163b2f' : '#a33a2b';
}
</script>
</body></html>"""
  return html.replace("__TOKEN__", safe)


@router.get("/reset-password", summary="Reset password page")
async def reset_password_page(token: str = ""):
  return HTMLResponse(_reset_page(token))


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
