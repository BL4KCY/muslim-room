from datetime import datetime

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field

from app.modules.users.types import (
  City,
  FullName,
  JoinMethod,
  Password,
  ProPlan,
  Username,
)


class UserBase(BaseModel):
  picture_url: str | None = None

  fullname: FullName

  username: Username | None = None

  email: EmailStr

  city: City | None = None

  is_verified: bool | None = None

  join_method: JoinMethod | None = None


class UserCreate(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={
      "examples": [
        {
          "fullname": "Alice Smith",
          "username": "alice",
          "email": "alice@example.com",
          "password": "correct-horse",
          "city": "Casablanca",
        }
      ]
    }
  )

  picture_url: str | None = None
  fullname: FullName
  username: Username
  email: EmailStr
  # None only for accounts created through a provider such as Google.
  password: Password | None
  city: City = City.GLOBAL


class UserUpdate(BaseModel):
  """Only the fields sent are changed. Send null to clear picture_url."""

  # Refuse other fields (email, username...) instead of silently ignoring them.
  model_config = ConfigDict(
    extra="forbid",
    json_schema_extra={"examples": [{"city": "Casablanca"}]},
  )

  picture_url: str | None = None
  fullname: FullName | None = None
  city: City | None = None


class UserResponse(UserBase):
  id: int
  # Reports whether pro is active now, not the raw column.
  is_pro: bool = Field(False, validation_alias=AliasChoices("has_active_pro", "is_pro"))
  pro_started_at: datetime | None = None
  pro_ends_at: datetime | None = None
  download_count: int = 0


class ProActivation(BaseModel):
  model_config = ConfigDict(
    extra="forbid", json_schema_extra={"examples": [{"plan": "monthly"}]}
  )

  plan: ProPlan


class UserRegistrationResponse(BaseModel):
  message: str
  email_sent: bool
  user_id: int


class VerificationRequest(BaseModel):
  model_config = ConfigDict(json_schema_extra={"examples": [{"code": "12345678"}]})

  code: str


class PasswordChangeRequest(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={
      "examples": [{"old_password": "correct-horse", "new_password": "newsecret"}]
    }
  )

  old_password: str = Field(min_length=1)
  new_password: Password


class DownloadResponse(BaseModel):
  download_count: int
  remaining: int | None  # None for pro users (unlimited)
