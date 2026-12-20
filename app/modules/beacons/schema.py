from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AssociatedEventResponse(BaseModel):
  id: int
  title: str
  description: str | None = None
  starts_at: str | None = None
  ends_at: str | None = None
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
  uuid: str
  major: int = Field(ge=0, le=65535)
  minor: int = Field(ge=0, le=65535)
  vote_event_id: int
  is_active: bool = True


class BeaconNestedCreate(BaseModel):
  """Beacon fields nested inside event creation: vote_event_id is set by the service."""

  uuid: str
  major: int = Field(ge=0, le=65535)
  minor: int = Field(ge=0, le=65535)
  is_active: bool = True


class BeaconUpdate(BaseModel):
  uuid: str
  major: int = Field(ge=0, le=65535)
  minor: int = Field(ge=0, le=65535)
  vote_event_id: int
  is_active: bool


class BeaconPatch(BaseModel):
  uuid: str | None = None
  major: int | None = Field(None, ge=0, le=65535)
  minor: int | None = Field(None, ge=0, le=65535)
  vote_event_id: int | None = None
  is_active: bool | None = None
