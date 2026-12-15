from fastapi import Response

from app.core.config import get_settings


def set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
  settings = get_settings()
  common = {
    "httponly": True,
    "secure": settings.auth_cookie_secure,
    "samesite": settings.auth_cookie_samesite,
    "path": "/",
  }
  response.set_cookie(
    settings.auth_cookie_name,
    access_token,
    max_age=settings.access_token_expire_minutes * 60,
    **common,
  )
  response.set_cookie(
    settings.refresh_cookie_name,
    refresh_token,
    max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
    **common,
  )


def clear_auth_cookies(response: Response) -> None:
  settings = get_settings()
  response.delete_cookie(settings.auth_cookie_name, path="/")
  response.delete_cookie(settings.refresh_cookie_name, path="/")
