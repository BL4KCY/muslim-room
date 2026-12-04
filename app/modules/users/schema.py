from pydantic import BaseModel, EmailStr

from app.modules.users.types import FullName, JoinMethod, Username


class UserBase(BaseModel):
  picture_url: str | None = None

  fullname: FullName

  username: Username | None = None

  email: EmailStr

  is_verified: bool | None = None

  join_method: JoinMethod | None = None


class UserCreate(BaseModel):
  picture_url: str | None = None
  fullname: FullName
  username: Username | None = None
  email: EmailStr
  password: str | None


class UserResponse(UserBase):
  id: int


class UserRegistrationResponse(BaseModel):
  message: str
  email_sent: bool
  user_id: int


class VerificationRequest(BaseModel):
  code: str
