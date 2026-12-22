from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.modules.users.types import Password


class UserCredentials(BaseModel):
  username: str
  password: str


class Token(BaseModel):
  access_token: str
  token_type: str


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


class ResendVerificationRequest(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={"examples": [{"email": "alice@example.com"}]}
  )

  email: EmailStr
