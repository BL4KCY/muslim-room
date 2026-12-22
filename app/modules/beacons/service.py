"""iBeacon management rules and transactions."""

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, col, select

from app.modules.beacons.model import Beacon
from app.modules.beacons.schema import (
  AssociatedEventResponse,
  BeaconDetectionResponse,
  BeaconPatch,
  BeaconResponse,
  normalize_uuid,
)
from app.modules.trackvote.model import VoteEvent
from app.modules.trackvote.permissions import can_view
from app.modules.trackvote.repository import get_event, get_invite
from app.modules.users.model import User


def _not_found() -> HTTPException:
  return HTTPException(status.HTTP_404_NOT_FOUND, detail="beacon not found")


def _event_not_found() -> HTTPException:
  return HTTPException(status.HTTP_404_NOT_FOUND, detail="vote event not found")


def _forbidden() -> HTTPException:
  return HTTPException(status.HTTP_403_FORBIDDEN, detail="not your event")


def _conflict(detail: str) -> HTTPException:
  return HTTPException(status.HTTP_409_CONFLICT, detail=detail)


def _beacon_response(beacon: Beacon, event=None) -> BeaconResponse:
  return BeaconResponse(
    id=beacon.id,
    uuid=beacon.uuid,
    major=beacon.major,
    minor=beacon.minor,
    vote_event_id=beacon.vote_event_id,
    is_active=beacon.is_active,
    created_at=beacon.created_at,
    updated_at=beacon.updated_at,
    event=_event_response(event) if event is not None else None,
  )


def _event_response(event) -> AssociatedEventResponse:
  return AssociatedEventResponse(
    id=event.id,
    title=event.title,
    description=event.description,
    starts_at=event.starts_at,
    ends_at=event.ends_at,
    is_active=event.is_active,
  )


def _load_owned_event(session: Session, user_id: int, event_id: int) -> VoteEvent:
  event = get_event(session, event_id)
  if event is None:
    raise _event_not_found()
  if event.owner_id != user_id:
    raise _forbidden()
  return event


def create_beacon(session: Session, user_id: int, body) -> BeaconResponse:
  event = _load_owned_event(session, user_id, body.vote_event_id)
  beacon = Beacon(
    uuid=body.uuid,
    major=body.major,
    minor=body.minor,
    vote_event_id=body.vote_event_id,
    is_active=body.is_active,
  )
  session.add(beacon)
  try:
    session.flush()
  except IntegrityError:
    raise _conflict("beacon identifier already registered") from None
  session.commit()
  return _beacon_response(beacon, event)


def detect_beacon(
  session: Session, user_id: int, beacon_uuid: str, major: int, minor: int
) -> BeaconDetectionResponse:
  try:
    normalized_uuid = normalize_uuid(beacon_uuid)
  except ValueError:
    return BeaconDetectionResponse(detected=False, beacon=None, event=None)
  statement = select(Beacon).where(
    Beacon.uuid == normalized_uuid,
    Beacon.major == major,
    Beacon.minor == minor,
  )
  beacon = session.exec(statement).first()
  if beacon is None or not beacon.is_active:
    return BeaconDetectionResponse(detected=False, beacon=None, event=None)
  event = beacon.vote_event
  if event is None or not event.is_active:
    return BeaconDetectionResponse(detected=False, beacon=None, event=None)
  # Same answer as an unknown beacon: don't leak events the user may not see.
  user = session.get(User, user_id)
  invite = get_invite(session, event.id, user_id)
  if not can_view(event, invite, user_id, user.city if user is not None else None):
    return BeaconDetectionResponse(detected=False, beacon=None, event=None)
  return BeaconDetectionResponse(
    detected=True,
    beacon=_beacon_response(beacon, event),
    event=_event_response(event),
  )


def get_beacons(session: Session, user_id: int) -> list[BeaconResponse]:
  """Beacons of the events this user owns, newest first."""
  statement = (
    select(Beacon, VoteEvent)
    .join(VoteEvent, col(VoteEvent.id) == col(Beacon.vote_event_id))
    .where(VoteEvent.owner_id == user_id)
    .order_by(col(Beacon.created_at).desc(), col(Beacon.id).desc())
  )
  return [_beacon_response(beacon, event) for beacon, event in session.exec(statement)]


def get_beacon_by_id(
  session: Session, user_id: int, beacon_id: int
) -> BeaconResponse | None:
  statement = select(Beacon).where(Beacon.id == beacon_id)
  beacon = session.exec(statement).first()
  if beacon is None:
    return None
  event = get_event(session, beacon.vote_event_id)
  if event is None or event.owner_id != user_id:
    return None
  return _beacon_response(beacon, event)


def update_beacon(
  session: Session, user_id: int, beacon_id: int, body
) -> BeaconResponse | None:
  statement = select(Beacon).where(Beacon.id == beacon_id)
  beacon = session.exec(statement).first()
  if beacon is None:
    return None
  event = get_event(session, beacon.vote_event_id)
  if event is None or event.owner_id != user_id:
    return None
  _load_owned_event(session, user_id, body.vote_event_id)
  beacon.uuid = body.uuid
  beacon.major = body.major
  beacon.minor = body.minor
  beacon.vote_event_id = body.vote_event_id
  if body.is_active is not None:
    beacon.is_active = body.is_active
  try:
    session.flush()
  except IntegrityError:
    raise _conflict("beacon identifier already registered") from None
  session.commit()
  event = get_event(session, beacon.vote_event_id)
  return _beacon_response(beacon, event)


def patch_beacon(
  session: Session, user_id: int, beacon_id: int, body: BeaconPatch
) -> BeaconResponse | None:
  statement = select(Beacon).where(Beacon.id == beacon_id)
  beacon = session.exec(statement).first()
  if beacon is None:
    return None
  event = get_event(session, beacon.vote_event_id)
  if event is None or event.owner_id != user_id:
    return None
  data = body.model_dump(exclude_none=True)
  if "vote_event_id" in data:
    _load_owned_event(session, user_id, data["vote_event_id"])
  for field, value in data.items():
    setattr(beacon, field, value)
  try:
    session.flush()
  except IntegrityError:
    raise _conflict("beacon identifier already registered") from None
  session.commit()
  event = get_event(session, beacon.vote_event_id)
  return _beacon_response(beacon, event)


def delete_beacon(session: Session, user_id: int, beacon_id: int) -> bool:
  statement = select(Beacon).where(Beacon.id == beacon_id)
  beacon = session.exec(statement).first()
  if beacon is None:
    return False
  event = get_event(session, beacon.vote_event_id)
  if event is None or event.owner_id != user_id:
    return False
  session.delete(beacon)
  session.commit()
  return True
