from typing import Annotated

from fastapi import APIRouter, Depends, Security
from fastapi.responses import HTMLResponse
from redis_fastapi import AsyncRedisDep

from app.core.rate_limit import make_rate_limit
from app.dependences import SessionDep
from app.modules.users.model import User
from app.modules.users.schema import (
  DownloadResponse,
  PasswordChangeRequest,
  ProActivation,
  UserResponse,
  UserUpdate,
  VerificationRequest,
)
from app.modules.users.service import (
  activate_pro,
  cancel_pro,
  change_password,
  consume_download,
  get_current_user,
  update_profile,
  verify_email_code,
)

router = APIRouter(prefix="/users", tags=["users"])


async def get_current_active_user(
  current_user: Annotated[User, Security(get_current_user, scopes=["me"])],
):
  return current_user


@router.get("/me", response_model=UserResponse)
def my_profile(
  current_user: Annotated[User, Depends(get_current_active_user)],
) -> UserResponse:
  return current_user


@router.post("/me/downloads", response_model=DownloadResponse)
def register_download(
  current_user: Annotated[User, Depends(get_current_active_user)],
  session: SessionDep,
) -> DownloadResponse:
  return consume_download(current_user, session)


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
  body: UserUpdate,
  current_user: Annotated[User, Depends(get_current_active_user)],
  session: SessionDep,
) -> UserResponse:
  return update_profile(current_user, body, session)


@router.post("/me/pro", response_model=UserResponse)
def activate_my_pro(
  body: ProActivation,
  current_user: Annotated[User, Depends(get_current_active_user)],
  session: SessionDep,
) -> UserResponse:
  return activate_pro(current_user, body.plan, session)


@router.delete("/me/pro", response_model=UserResponse)
def cancel_my_pro(
  current_user: Annotated[User, Depends(get_current_active_user)],
  session: SessionDep,
) -> UserResponse:
  return cancel_pro(current_user, session)


verify_rate_limit = make_rate_limit(5, 60)


def _verify_page(title: str, message: str) -> str:
  return (
    "<!DOCTYPE html><html lang='en'><head><meta charset='UTF-8'>"
    "<meta name='viewport' content='width=device-width,initial-scale=1'>"
    f"<title>{title}</title></head>"
    "<body style='margin:0;padding:40px 16px;background:#f6f3ea;"
    "font-family:Georgia,serif;'>"
    "<div style='max-width:520px;margin:0 auto;background:#fffdf8;"
    "border:1px solid #d8c9a7;border-radius:14px;overflow:hidden;'>"
    "<div style='background:#163b2f;padding:24px;text-align:center;"
    "border-bottom:4px solid #c8a45d;color:#f7f2e7;font-size:22px;"
    "font-weight:bold;'>Muslim Room</div>"
    "<div style='padding:32px;color:#2f3b35;line-height:1.7;'>"
    f"<h2 style='margin:0 0 12px 0;color:#163b2f;'>{title}</h2>"
    f"<p style='margin:0;'>{message}</p></div></div></body></html>"
  )


@router.get("/{user_id}/verify", dependencies=[Depends(verify_rate_limit)])
async def verify_email_link(
  user_id: int,
  code: str,
  session: SessionDep,
  redis: AsyncRedisDep,
):
  try:
    await verify_email_code(user_id, code, session, redis)
  except Exception as exc:
    detail = getattr(exc, "detail", "Invalid or expired verification code")
    return HTMLResponse(
      _verify_page("Verification failed", str(detail)), status_code=400
    )
  return HTMLResponse(
    _verify_page(
      "Email verified", "Your email is verified. You can return to the app and sign in."
    )
  )


@router.post("/{user_id}/verify", dependencies=[Depends(verify_rate_limit)])
async def verify_email(
  user_id: int,
  body: VerificationRequest,
  session: SessionDep,
  redis: AsyncRedisDep,
):
  await verify_email_code(user_id, body.code, session, redis)
  return {"message": f"User {user_id} verified successfully"}


@router.post("/me/password", dependencies=[Depends(verify_rate_limit)])
async def change_my_password(
  body: PasswordChangeRequest,
  current_user: Annotated[User, Depends(get_current_active_user)],
  session: SessionDep,
  redis: AsyncRedisDep,
):
  await change_password(
    current_user, body.old_password, body.new_password, session, redis
  )
  return {"message": "Password changed successfully"}
