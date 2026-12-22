from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.modules.beacons.schema import BeaconNestedCreate
from app.modules.trackvote.model import Visibility, VoteLicense
from app.modules.users.types import City

EventTitle = Annotated[
  str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
]


class EventCreate(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={
      "example": {
        "title": "Friday",
        "visibility": "public",
        "vote_license": "everyone",
        "city": "Casablanca",
        "starts_at": "2026-12-21T19:00:00Z",
        "ends_at": "2026-12-21T22:00:00Z",
        "is_active": True,
        "beacon": {
          "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
          "major": 1,
          "minor": 2,
          "is_active": True,
        },
      }
    }
  )

  title: EventTitle
  visibility: Visibility = Visibility.PUBLIC
  vote_license: VoteLicense = VoteLicense.EVERYONE
  city: City = City.GLOBAL
  beacon: BeaconNestedCreate | None = None


class EventUpdate(BaseModel):
  title: EventTitle | None = None
  visibility: Visibility | None = None
  vote_license: VoteLicense | None = None
  city: City | None = None


class SuggestionCreate(BaseModel):
  """Only ids: showing names and playing audio is the client's job."""

  reciter_id: Annotated[int, Field(gt=0, le=1_000_000)]
  moshaf_id: Annotated[int, Field(gt=0, le=1_000_000)]
  surah_number: Annotated[int, Field(ge=1, le=114)]


class TrackRef(BaseModel):
  model_config = ConfigDict(from_attributes=True)

  reciter_id: int
  moshaf_id: int
  surah_number: int


class SuggestionOut(TrackRef):
  id: int
  suggested_by: int | None
  # None when the user was deleted. Filled in by the service.
  suggested_by_username: str | None = None
  votes: int = 0
  # True when this is the suggestion the current user voted for.
  voted: bool = False


class EventSummary(BaseModel):
  model_config = ConfigDict(from_attributes=True)

  id: int
  owner_id: int
  title: str
  visibility: Visibility
  vote_license: VoteLicense
  city: City
  version: int
  # Filled in by the service, per user.
  is_member: bool = False
  member_count: int = 1
  # The suggestion that would play next (most votes), or None.
  next_track: SuggestionOut | None = None
  now_playing: TrackRef | None = None


class EventDetail(EventSummary):
  is_owner: bool
  can_vote: bool
  # Best first: most votes, then oldest.
  suggestions: list[SuggestionOut]


class InviteIn(BaseModel):
  username: Annotated[str, Field(min_length=1, max_length=50)]


class InviteOut(BaseModel):
  user_id: int
  username: str | None
