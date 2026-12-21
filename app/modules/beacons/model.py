from datetime import UTC, datetime

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

from app.modules.trackvote.model import VoteEvent


class Beacon(SQLModel, table=True):
  __tablename__ = "ibeacons"

  id: int | None = Field(default=None, primary_key=True)
  uuid: str = Field(index=True)

  major: int = Field(ge=0, le=65535)

  minor: int = Field(ge=0, le=65535)

  vote_event_id: int = Field(
    foreign_key="vote_events.id", index=True, ondelete="CASCADE"
  )

  vote_event: VoteEvent = Relationship(back_populates="beacons")

  is_active: bool = Field(default=True)

  created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))

  updated_at: datetime = Field(
    default_factory=lambda: datetime.now(UTC),
    sa_column_kwargs={"onupdate": lambda: datetime.now(UTC)},
  )

  __table_args__ = (
    UniqueConstraint("uuid", "major", "minor", name="uq_ibeacons_identifier"),
  )
