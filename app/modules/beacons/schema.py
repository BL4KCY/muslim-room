from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field


def normalize_uuid(value: str) -> str:
  """One spelling per UUID, so lookups and the unique constraint are reliable."""
  return str(UUID(value))


BeaconUuid = Annotated[str, AfterValidator(normalize_uuid)]


class AssociatedEventResponse(BaseModel):
  id: int
  title: str
  description: str | None = None
  starts_at: datetime | None = None
  ends_at: datetime | None = None
  is_active: bool = True


class BeaconResponse(BaseModel):
  model_config = ConfigDict(from_attributes=True)

  id: int | None = None
  uuid: str
  major: int
  minor: int
  vote_event_id: int | None = None
  is_active: bool = True
  created_at: datetime | None = None
  updated_at: datetime | None = None
  event: AssociatedEventResponse | None = None


class BeaconDetectionResponse(BaseModel):
  detected: bool
  beacon: BeaconResponse | None = None
  event: AssociatedEventResponse | None = None


class BeaconCreate(BaseModel):
  uuid: BeaconUuid
  major: int = Field(ge=0, le=65535)
  minor: int = Field(ge=0, le=65535)
  vote_event_id: int
  is_active: bool = True


class BeaconNestedCreate(BaseModel):
  """Beacon fields nested inside event creation: vote_event_id is set by the service."""

  uuid: BeaconUuid
  major: int = Field(ge=0, le=65535)
  minor: int = Field(ge=0, le=65535)
  is_active: bool = True


class BeaconUpdate(BaseModel):
  uuid: BeaconUuid
  major: int = Field(ge=0, le=65535)
  minor: int = Field(ge=0, le=65535)
  vote_event_id: int
  is_active: bool


class BeaconPatch(BaseModel):
  uuid: BeaconUuid | None = None
  major: int | None = Field(None, ge=0, le=65535)
  minor: int | None = Field(None, ge=0, le=65535)
  vote_event_id: int | None = None
  is_active: bool | None = None
