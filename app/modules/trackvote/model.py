from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel

from app.modules.playlists.model import Visibility

__all__ = [
  "Suggestion",
  "Visibility",
  "Vote",
  "VoteEvent",
  "VoteEventInvite",
  "VoteLicense",
]


class VoteLicense(StrEnum):
  EVERYONE = "everyone"  # anyone who can view may suggest and vote
  INVITED = "invited"  # only the owner and invited / joined members


class VoteEvent(SQLModel, table=True):
  __tablename__ = "vote_events"

  id: int | None = Field(default=None, primary_key=True)
  owner_id: int = Field(foreign_key="user.id", index=True, ondelete="CASCADE")
  name: str = Field(max_length=100)
  visibility: Visibility = Visibility.PUBLIC
  vote_license: VoteLicense = VoteLicense.EVERYONE
  # Goes up by one on every change, so clients can detect missed events.
  version: int = 0
  # The track that won the last round (ids only: playback is the client's job).
  now_playing_reciter_id: int | None = None
  now_playing_moshaf_id: int | None = None
  now_playing_surah_number: int | None = None
  created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class VoteEventInvite(SQLModel, table=True):
  __tablename__ = "vote_event_invites"

  event_id: int = Field(
    foreign_key="vote_events.id", primary_key=True, ondelete="CASCADE"
  )
  user_id: int = Field(
    foreign_key="user.id", primary_key=True, index=True, ondelete="CASCADE"
  )


class Suggestion(SQLModel, table=True):
  __tablename__ = "vote_suggestions"
  # The database refuses the same track twice, even if two requests race.
  __table_args__ = (
    UniqueConstraint(
      "event_id",
      "reciter_id",
      "moshaf_id",
      "surah_number",
      name="uq_vote_suggestions_track",
    ),
  )

  id: int | None = Field(default=None, primary_key=True)
  event_id: int = Field(foreign_key="vote_events.id", index=True, ondelete="CASCADE")
  reciter_id: int
  moshaf_id: int
  surah_number: int
  suggested_by: int | None = Field(
    default=None, foreign_key="user.id", ondelete="SET NULL"
  )
  created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class Vote(SQLModel, table=True):
  """One row per user per event: the primary key allows only one vote each."""

  __tablename__ = "vote_votes"

  event_id: int = Field(
    foreign_key="vote_events.id", primary_key=True, ondelete="CASCADE"
  )
  user_id: int = Field(
    foreign_key="user.id", primary_key=True, index=True, ondelete="CASCADE"
  )
  suggestion_id: int = Field(
    foreign_key="vote_suggestions.id", index=True, ondelete="CASCADE"
  )
