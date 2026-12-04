import asyncio
import smtplib
from email.message import EmailMessage

from jinja2 import Environment, FileSystemLoader
from pydantic import EmailStr

from app.core.config import get_settings

app_settings = get_settings()

env = Environment(loader=FileSystemLoader("app/templates"), autoescape=True)

template = env.get_template("ver_email.html")


def render_verification_email(user_id: int, username: str, verification_code: str):
  verify_url = (
    f"{app_settings.app_public_url.rstrip('/')}/api/v1/users/{user_id}/verify"
    f"?code={verification_code}"
  )
  return template.render(
    app_name=app_settings.app_name,
    user_name=username,
    verification_code=verification_code,
    verify_url=verify_url,
    expiry_minutes=int(
      app_settings.verification_code_expiration_time.total_seconds() / 60
    ),
    support_email=app_settings.support_email,
  )


def _send_email_sync(to_email: str, subject: str, html: str) -> None:
  msg = EmailMessage()
  msg["Subject"] = subject
  msg["From"] = app_settings.smtp_from_email or app_settings.smtp_user
  msg["To"] = to_email
  msg.set_content("Use an HTML-capable email client to view this message.")
  msg.add_alternative(html, subtype="html")

  with smtplib.SMTP(app_settings.smtp_host, app_settings.smtp_port, timeout=20) as smtp:
    if app_settings.smtp_use_tls:
      smtp.starttls()
    if app_settings.smtp_user:
      smtp.login(app_settings.smtp_user, app_settings.smtp_password.get_secret_value())
    smtp.send_message(msg)


async def send_verification_email(
  user_id: int, username: str, email: EmailStr, verification_code: str
):
  await asyncio.to_thread(
    _send_email_sync,
    email,
    "Muslim-room verification code",
    render_verification_email(user_id, username, verification_code),
  )


reset_template = env.get_template("reset_password.html")


def render_reset_password_email(username: str, token: str):
  base = app_settings.app_public_url.rstrip("/")
  reset_url = f"{base}/api/v1/auth/reset-password?token={token}"
  return reset_template.render(
    app_name=app_settings.app_name,
    user_name=username,
    reset_token=token,
    reset_url=reset_url,
    expiry_minutes=int(
      app_settings.password_reset_expiration_time.total_seconds() / 60
    ),
    support_email=app_settings.support_email,
  )


async def send_password_reset_email(username: str, email: EmailStr, token: str):
  await asyncio.to_thread(
    _send_email_sync,
    email,
    "Muslim-room password reset",
    render_reset_password_email(username, token),
  )
