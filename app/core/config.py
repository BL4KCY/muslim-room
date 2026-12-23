from datetime import timedelta
from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
  model_config = SettingsConfigDict(
    env_file=".env",
    env_file_encoding="utf-8",
    case_sensitive=False,
    extra="ignore",
  )

  # Application
  app_name: str = "Muslim Room"
  app_version: str = "1.0.0"
  debug: bool = False
  environment: str = "development"
  session_secret: str
  host: str = "localhost"
  port: int = 8000
  app_public_url: str = "http://localhost:8000"
  google_post_login_redirect: str = "http://localhost:5173"
  # App links that may receive a token after Google sign-in. Exact matches only.
  google_mobile_redirects: list[str] = ["quranroom://auth/google"]

  # Database
  database_url: str
  # database_pool_size: int = 20
  # database_max_overflow: int = 10

  # Authentication
  secret_key: SecretStr
  access_token_expire_minutes: int = 30
  refresh_token_expire_days: int = 7
  auth_cookie_name: str = "mr_access"
  refresh_cookie_name: str = "mr_refresh"
  auth_cookie_secure: bool = True
  auth_cookie_samesite: Literal["lax", "strict", "none"] = "lax"

  google_client_id: str
  google_client_secret: str
  google_redirect_uri: str

  # External Services
  redis_url: str
  redis_prefix: str = "muslim_room_"
  redis_default_ttl: int = 60
  redis_max_connections: int = 20

  # SMTP (Gmail)
  smtp_host: str = "smtp.gmail.com"
  smtp_port: int = 587
  smtp_user: str = ""
  smtp_password: SecretStr = SecretStr("")
  smtp_from_email: str = ""
  smtp_use_tls: bool = True

  ## email verification
  verification_code_expiration_time: timedelta = timedelta(minutes=15)
  password_reset_expiration_time: timedelta = timedelta(minutes=15)
  support_email: str = "muslim-room@example.com"

  # CORS
  allowed_origins: list[str] = ["http://localhost:8000"]

  @property
  def async_database_url(self):
    return self.database_url.replace("postgresql://", "postgresql+asyncpg://")


@lru_cache
def get_settings() -> Settings:
  return Settings()
