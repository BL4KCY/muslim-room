from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

password_hash = PasswordHash.recommended()
TOKEN_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
  return password_hash.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
  return password_hash.verify(plain_password, hashed_password)


def create_access_token(payload: dict) -> str:
  settings = get_settings()
  issued_at = datetime.now(UTC)
  claims = {
    **payload,
    "iat": issued_at,
    "exp": issued_at + timedelta(minutes=settings.access_token_expire_minutes),
  }
  return jwt.encode(claims, settings.secret_key.get_secret_value(), TOKEN_ALGORITHM)


def decode_access_token(token: str) -> dict:
  settings = get_settings()
  return jwt.decode(
    token,
    settings.secret_key.get_secret_value(),
    algorithms=[TOKEN_ALGORITHM],
    options={"require": ["exp", "sub"]},
  )
