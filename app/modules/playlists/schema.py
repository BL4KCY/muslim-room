from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.modules.playlists.model import EditLicense, Visibility

PlaylistName = Annotated[
  str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
]


class PlaylistCreate(BaseModel):
  name: PlaylistName
  visibility: Visibility = Visibility.PUBLIC
  edit_license: EditLicense = EditLicense.EVERYONE


class PlaylistUpdate(BaseModel):
  name: PlaylistName | None = None
  visibility: Visibility | None = None
  edit_license: EditLicense | None = None


class PlaylistSummary(BaseModel):
  model_config = ConfigDict(from_attributes=True)

  id: int
  owner_id: int
  name: str
  visibility: Visibility
  edit_license: EditLicense
  version: int
  # Per user: filled in by the service, not stored on the playlist.
  # True for the owner and for anyone with an invite row. Filled in by the service.
  is_member: bool = False
  # Owner plus invited users. Filled in by the service.
  member_count: int = 1


class TrackOut(BaseModel):
  model_config = ConfigDict(from_attributes=True)

  id: int
  reciter_id: int
  moshaf_id: int
  surah_number: int
  title: str
  reciter_name: str
  audio_url: str
  position: int
  added_by: int | None
  # None when the user was deleted. Filled in by the service.
  added_by_username: str | None = None


class PlaylistDetail(PlaylistSummary):
  is_owner: bool
  can_edit: bool
  tracks: list[TrackOut]


class InviteIn(BaseModel):
  username: Annotated[str, Field(min_length=1, max_length=50)]
  can_edit: bool = False


class InviteOut(BaseModel):
  user_id: int
  username: str | None
  can_edit: bool


class TrackCreate(BaseModel):
  """Only ids: the server looks up the title and audio URL itself."""

  reciter_id: Annotated[int, Field(gt=0, le=1_000_000)]
  moshaf_id: Annotated[int, Field(gt=0, le=1_000_000)]
  surah_number: Annotated[int, Field(ge=1, le=114)]


class TrackMove(BaseModel):
  # None means "move to the start".
  after_track_id: int | None = None
