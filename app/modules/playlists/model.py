from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import Index
from sqlmodel import Field, SQLModel


class Visibility(StrEnum):
  PUBLIC = "public"
  PRIVATE = "private"


class EditLicense(StrEnum):
  EVERYONE = "everyone"  # anyone who can view may edit
  INVITED = "invited"  # only the owner and invitees with can_edit


class Playlist(SQLModel, table=True):
  __tablename__ = "playlists"

  id: int | None = Field(default=None, primary_key=True)
  owner_id: int = Field(foreign_key="user.id", index=True, ondelete="CASCADE")
  name: str = Field(max_length=100)
  visibility: Visibility = Visibility.PUBLIC
  edit_license: EditLicense = EditLicense.EVERYONE
  # Goes up by one on every change, so clients can detect missed events.
  version: int = 0
  created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class PlaylistTrack(SQLModel, table=True):
  __tablename__ = "playlist_tracks"
  __table_args__ = (Index("ix_playlist_tracks_order", "playlist_id", "position"),)

  id: int | None = Field(default=None, primary_key=True)
  playlist_id: int = Field(foreign_key="playlists.id", ondelete="CASCADE")
  reciter_id: int
  moshaf_id: int
  surah_number: int
  title: str
  reciter_name: str
  audio_url: str
  position: int
  added_by: int | None = Field(default=None, foreign_key="user.id", ondelete="SET NULL")


class PlaylistInvite(SQLModel, table=True):
  __tablename__ = "playlist_invites"

  playlist_id: int = Field(
    foreign_key="playlists.id", primary_key=True, ondelete="CASCADE"
  )
  user_id: int = Field(
    foreign_key="user.id", primary_key=True, index=True, ondelete="CASCADE"
  )
  can_edit: bool = False


class PlaylistFavourite(SQLModel, table=True):
  """One row = this user marked this playlist as a favourite."""

  __tablename__ = "playlist_favourites"

  playlist_id: int = Field(
    foreign_key="playlists.id", primary_key=True, ondelete="CASCADE"
  )
  user_id: int = Field(
    foreign_key="user.id", primary_key=True, index=True, ondelete="CASCADE"
  )
