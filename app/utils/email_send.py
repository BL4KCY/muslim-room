import resend
from jinja2 import Environment, FileSystemLoader
from pydantic import EmailStr

from app.core.config import get_settings

app_settings = get_settings()

env = Environment(loader=FileSystemLoader("app/templates"), autoescape=True)

template = env.get_template("ver_email.html")


def render_verification_email(
  user_id: int,
  verification_code: str,
):
  return template.render(
    app_name=app_settings.app_name,
    user_name=user_id,
    verification_code=verification_code,
    expiry_minutes=int(
      app_settings.verification_code_expiration_time.total_seconds() / 60
    ),
    support_email=app_settings.support_email,
  )


async def send_verification_email(
  user_id: int, email: EmailStr, verification_code: str
):
  return await resend.Emails.send_async(
    {
      "from": "Muslim-room <onboarding@resend.dev>",
      "to": email,
      "subject": "Muslim-room verification code",
      "html": render_verification_email(user_id, verification_code),
    }
  )


reset_template = env.get_template("reset_password.html")


def render_reset_password_email(token: str):
  return reset_template.render(
    app_name=app_settings.app_name,
    reset_token=token,
    expiry_minutes=int(
      app_settings.password_reset_expiration_time.total_seconds() / 60
    ),
    support_email=app_settings.support_email,
  )


async def send_password_reset_email(email: EmailStr, token: str):
  return await resend.Emails.send_async(
    {
      "from": "Muslim-room <onboarding@resend.dev>",
      "to": email,
      "subject": "Muslim-room password reset",
      "html": render_reset_password_email(token),
    }
  )
