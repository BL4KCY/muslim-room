import resend
from jinja2 import Environment, FileSystemLoader
from pydantic import EmailStr

from app.core.config import get_settings
from app.utils.code_generator import generate_verification_code

app_settings = get_settings()

env = Environment(
  loader=FileSystemLoader('app/templates'),
  autoescape=True
)

template = env.get_template('ver_email.html')

def render_verification_email(
    user_id: int,
    verification_code: str,
  ):
  protocol = "https" if app_settings.environment == "production" else "http"
  host = app_settings.host
  port = app_settings.port

  return template.render(
    app_name=app_settings.app_name,
    user_name=user_id,
    verification_code=verification_code,
    verification_url=f"{protocol}://{host}:{port}/api/v1/users/{user_id}/verify?code={verification_code}",
    expiry_minutes=int(
      app_settings.verification_code_expiration_time.total_seconds() / 60
    ),
    support_email=app_settings.support_email,
  )


async def send_verification_email(
  user_id: int, email: EmailStr, verification_code: str
):
  return await resend.Emails.send_async({
    "from": "Muslim-room <onboarding@resend.dev>",
    "to": email,
    "subject": "Muslim-room Verification code and link",
    "html": render_verification_email(user_id, verification_code)
  })

if __name__ == "__main__":
  # Example usage
  resend.api_key = app_settings.smtp_resend_apikey
  email = "mostafafarssiui@gmail.com"
  user_id = 1
  send_verification_email(user_id, email, generate_verification_code())