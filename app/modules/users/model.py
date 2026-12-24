from datetime import UTC, datetime

from pydantic import EmailStr
from sqlalchemy import Index, text
from sqlmodel import Field, SQLModel

from app.modules.users.types import City, FullName, JoinMethod, Username

# Validatros


class UserBase(SQLModel):
  picture_url: str | None = None

  fullname: FullName

  username: Username | None = Field(default=None, index=True, unique=True)

  email: EmailStr = Field(index=True, unique=True)

  hashed_password: str | None = None

  is_verified: bool = False

  is_pro: bool = False

  pro_started_at: datetime | None = None

  pro_ends_at: datetime | None = None

  download_count: int = 0

  join_method: JoinMethod


class User(UserBase, table=True):
  # One account per email, whatever the capital letters.
  __table_args__ = (Index("uq_user_email_lower", text("lower(email)"), unique=True),)

  id: int | None = Field(None, primary_key=True)

  @property
  def has_active_pro(self) -> bool:
    """Pro and not expired. No end date means lifetime."""
    if not self.is_pro:
      return False
    if self.pro_ends_at is None:
      return True
    ends_at = self.pro_ends_at
    if ends_at.tzinfo is None:  # SQLite hands back naive datetimes
      ends_at = ends_at.replace(tzinfo=UTC)
    return ends_at > datetime.now(UTC)

  city: City = Field(default=City.GLOBAL, index=True)

  created_at: datetime = Field(
    default_factory=lambda: datetime.now(UTC),
  )

  updated_at: datetime = Field(
    default_factory=lambda: datetime.now(UTC),
    sa_column_kwargs={"onupdate": lambda: datetime.now(UTC)},
  )
