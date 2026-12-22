from datetime import UTC, datetime
from typing import Annotated, Self

from pydantic import (
  AfterValidator,
  AwareDatetime,
  BaseModel,
  ConfigDict,
  Field,
  StringConstraints,
  model_validator,
)

from app.modules.beacons.schema import BeaconNestedCreate
from app.modules.trackvote.model import Visibility, VoteLicense
from app.modules.users.types import City

EventTitle = Annotated[
  str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
]
EventDescription = Annotated[
  str, StringConstraints(strip_whitespace=True, max_length=1000)
]


def _to_utc(value: datetime) -> datetime:
  try:
    return value.astimezone(UTC)
  except OverflowError:
    raise ValueError("date is out of range") from None


# A timezone is required: "19:00" alone means different moments in each city.
EventTime = Annotated[AwareDatetime, AfterValidator(_to_utc)]


class EventCreate(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={
      "example": {
        "title": "Friday",
        "description": "Weekly listening session",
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
  description: EventDescription | None = None
  starts_at: EventTime | None = None
  ends_at: EventTime | None = None
  is_active: bool = True
  beacon: BeaconNestedCreate | None = None

  @model_validator(mode="after")
  def _ends_after_start(self) -> Self:
    if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
      raise ValueError("ends_at must be after starts_at")
    return self


class EventUpdate(BaseModel):
  """Only the fields sent are changed.

  Send null to clear description, starts_at or ends_at; null is ignored for the
  other fields. The service checks the dates, because one may already be stored.
  """

  title: EventTitle | None = None
  visibility: Visibility | None = None
  vote_license: VoteLicense | None = None
  city: City | None = None
  description: EventDescription | None = None
  starts_at: EventTime | None = None
  ends_at: EventTime | None = None
  is_active: bool | None = None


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
  description: str | None
  starts_at: datetime | None
  ends_at: datetime | None
  is_active: bool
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
