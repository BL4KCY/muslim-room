from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.modules.users.types import Password


class UserCredentials(BaseModel):
  username: str
  password: str


class Token(BaseModel):
  access_token: str
  token_type: str


class MobileToken(Token):
  """The website gets its refresh token in an HttpOnly cookie instead."""

  refresh_token: str


class RefreshRequest(BaseModel):
  refresh_token: str = Field(min_length=1, max_length=128)


class TokenData(BaseModel):
  username: str | None = None
  scopes: list[str] = []


class ForgotPasswordRequest(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={"examples": [{"email": "alice@example.com"}]}
  )

  email: EmailStr


class ResetPasswordRequest(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={
      "examples": [{"token": "reset-token-from-email", "new_password": "newsecret"}]
    }
  )

  token: str = Field(min_length=1)
  new_password: Password


class GoogleExchangeRequest(BaseModel):
  """The code from the app link, and the secret whose hash started the login."""

  code: str = Field(min_length=1, max_length=128)
  code_verifier: str = Field(pattern=r"^[A-Za-z0-9._~-]{43,128}$")


class ResendVerificationRequest(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={"examples": [{"email": "alice@example.com"}]}
  )

  email: EmailStr
