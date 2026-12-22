"""Vote event rules and transactions.

Every change follows the same steps: lock the event row, check permission,
apply the change, raise the version, commit. The caller publishes the returned
events afterwards.

Why the lock matters: two people voting, suggesting or advancing at the same
moment queue up behind `SELECT ... FOR UPDATE`, so each one sees the result of
the one before. The primary key of `Vote` and the unique constraint of
`Suggestion` are a second line of defence inside the database itself.
"""

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session

from app.modules.beacons.model import Beacon
from app.modules.trackvote import permissions, repository
from app.modules.trackvote.events import AccessChanged, AccessRevoked, Event, Updated
from app.modules.trackvote.model import (
  Suggestion,
  Visibility,
  Vote,
  VoteEvent,
  VoteEventInvite,
  VoteLicense,
)
from app.modules.trackvote.schema import (
  EventCreate,
  EventDetail,
  EventSummary,
  EventUpdate,
  InviteIn,
  InviteOut,
  SuggestionCreate,
  SuggestionOut,
  TrackRef,
)
from app.modules.users.model import User
from app.modules.users.service import get_user_by_username
from app.modules.users.types import City

MAX_SUGGESTIONS = 200
CLEARABLE_FIELDS = {"description", "starts_at", "ends_at"}


def _not_found() -> HTTPException:
  # Same answer for "missing" and "private": don't leak private events.
  return HTTPException(status.HTTP_404_NOT_FOUND, detail="event not found")


def _forbidden(detail: str) -> HTTPException:
  return HTTPException(status.HTTP_403_FORBIDDEN, detail=detail)


def _conflict(detail: str) -> HTTPException:
  return HTTPException(status.HTTP_409_CONFLICT, detail=detail)


def _user_city(session: Session, user_id: int) -> City | None:
  user = session.get(User, user_id)
  return user.city if user is not None else None


def _load(
  session: Session, event_id: int, user_id: int, *, lock: bool = False
) -> tuple[VoteEvent, VoteEventInvite | None]:
  event = repository.get_event(session, event_id, lock=lock)
  if event is None:
    raise _not_found()
  invite = repository.get_invite(session, event_id, user_id)
  if not permissions.can_view(event, invite, user_id, _user_city(session, user_id)):
    raise _not_found()
  return event, invite


def _load_for_vote(session: Session, event_id: int, user_id: int) -> VoteEvent:
  event, invite = _load(session, event_id, user_id, lock=True)
  if not permissions.can_vote(event, invite, user_id, _user_city(session, user_id)):
    raise _forbidden("you cannot suggest or vote in this event")
  return event


def _load_as_owner(
  session: Session, event_id: int, user_id: int, *, lock: bool = False
) -> VoteEvent:
  event, _ = _load(session, event_id, user_id, lock=lock)
  if event.owner_id != user_id:
    raise _forbidden("only the owner can do this")
  return event


def _is_restricted(event: VoteEvent) -> bool:
  """True when being a member is needed to vote or to see the event."""
  return (
    event.visibility == Visibility.PRIVATE or event.vote_license == VoteLicense.INVITED
  )


def _now_playing(event: VoteEvent) -> TrackRef | None:
  if (
    event.now_playing_reciter_id is None
    or event.now_playing_moshaf_id is None
    or event.now_playing_surah_number is None
  ):
    return None
  return TrackRef(
    reciter_id=event.now_playing_reciter_id,
    moshaf_id=event.now_playing_moshaf_id,
    surah_number=event.now_playing_surah_number,
  )


def _suggestion_out(
  suggestion: Suggestion, votes: int, my_vote: int | None, names: dict[int, str]
) -> SuggestionOut:
  return SuggestionOut.model_validate(suggestion).model_copy(
    update={
      "votes": votes,
      "voted": suggestion.id == my_vote,
      "suggested_by_username": names.get(suggestion.suggested_by),
    }
  )


def _names(session: Session, ranked: list[tuple[Suggestion, int]]) -> dict[int, str]:
  return repository.usernames(
    session, {s.suggested_by for s, _ in ranked if s.suggested_by is not None}
  )


def _summary(
  event: VoteEvent,
  user_id: int,
  *,
  is_member: bool,
  member_count: int,
  next_track: SuggestionOut | None,
) -> EventSummary:
  return EventSummary.model_validate(event).model_copy(
    update={
      "is_member": is_member,
      "member_count": member_count,
      "next_track": next_track,
      "now_playing": _now_playing(event),
    }
  )


def _detail(
  session: Session,
  event: VoteEvent,
  user_id: int,
  invite: VoteEventInvite | None = None,
) -> EventDetail:
  if invite is None:
    invite = repository.get_invite(session, event.id, user_id)
  ranked = repository.ranked_suggestions(session, [event.id])
  names = _names(session, ranked)
  my_vote = repository.user_votes(session, user_id, [event.id]).get(event.id)
  suggestions = [_suggestion_out(s, v, my_vote, names) for s, v in ranked]
  counts = repository.invite_counts(session, [event.id])
  summary = _summary(
    event,
    user_id,
    is_member=event.owner_id == user_id or invite is not None,
    member_count=1 + counts.get(event.id, 0),
    next_track=suggestions[0] if suggestions else None,
  )
  return EventDetail(
    **summary.model_dump(),
    is_owner=event.owner_id == user_id,
    can_vote=permissions.can_vote(event, invite, user_id, _user_city(session, user_id)),
    suggestions=suggestions,
  )


def _commit_change(
  session: Session, event: VoteEvent, user_id: int, action: str
) -> tuple[EventDetail, list[Event]]:
  event.version += 1
  session.add(event)
  try:
    session.flush()
  except IntegrityError:
    # Only reachable if the database refused a duplicate: report it, don't crash.
    raise _conflict("someone else just did the same thing") from None
  # Build the answer while we still hold the lock, so it matches this version.
  detail = _detail(session, event, user_id)
  session.commit()
  return detail, [Updated(detail.id, detail.version, action)]


# ------------------------------------------------------------------- events


def create_event(session: Session, user_id: int, body: EventCreate) -> EventDetail:
  event = VoteEvent(owner_id=user_id, **body.model_dump(exclude={"beacon"}))
  session.add(event)
  session.flush()
  if body.beacon is not None:
    beacon = Beacon(
      uuid=body.beacon.uuid,
      major=body.beacon.major,
      minor=body.beacon.minor,
      vote_event_id=event.id,
      is_active=body.beacon.is_active,
    )
    session.add(beacon)
    try:
      session.flush()
    except IntegrityError:
      raise _conflict("beacon identifier already registered") from None
  detail = _detail(session, event, user_id)
  session.commit()
  return detail


def list_events(session: Session, user_id: int) -> list[EventSummary]:
  members = repository.member_ids(session, user_id)
  events = repository.list_visible(session, user_id)
  ids = [event.id for event in events]
  counts = repository.invite_counts(session, ids)
  ranked = repository.ranked_suggestions(session, ids)
  names = _names(session, ranked)
  my_votes = repository.user_votes(session, user_id, ids)
  leaders: dict[int, SuggestionOut] = {}
  for suggestion, votes in ranked:  # best first, so the first one seen leads
    if suggestion.event_id not in leaders:
      leaders[suggestion.event_id] = _suggestion_out(
        suggestion, votes, my_votes.get(suggestion.event_id), names
      )
  return [
    _summary(
      event,
      user_id,
      is_member=event.owner_id == user_id or event.id in members,
      member_count=1 + counts.get(event.id, 0),
      next_track=leaders.get(event.id),
    )
    for event in events
  ]


def get_event(session: Session, user_id: int, event_id: int) -> EventDetail:
  event, invite = _load(session, event_id, user_id)
  return _detail(session, event, user_id, invite)


def update_event(
  session: Session, user_id: int, event_id: int, body: EventUpdate
) -> tuple[EventDetail, list[Event]]:
  event = _load_as_owner(session, event_id, user_id, lock=True)
  was_public = event.visibility == Visibility.PUBLIC
  changes = {
    field: value
    for field, value in body.model_dump(exclude_unset=True).items()
    if value is not None or field in CLEARABLE_FIELDS
  }
  starts_at = changes.get("starts_at", event.starts_at)
  ends_at = changes.get("ends_at", event.ends_at)
  if starts_at and ends_at and ends_at <= starts_at:
    raise HTTPException(
      status.HTTP_422_UNPROCESSABLE_CONTENT, detail="ends_at must be after starts_at"
    )
  event.sqlmodel_update(changes)
  became_private = was_public and event.visibility == Visibility.PRIVATE
  if _is_restricted(event):
    repository.delete_votes_of_outsiders(session, event)
  detail, events = _commit_change(session, event, user_id, "settings_changed")
  if became_private:
    events.append(AccessChanged(event_id))
  return detail, events


def join_event(
  session: Session, user_id: int, event_id: int
) -> tuple[EventDetail, list[Event]]:
  """Become a member of an event you can see. Stored as a plain invite."""
  event, invite = _load(session, event_id, user_id, lock=True)
  if event.owner_id == user_id:
    raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="you are the owner")
  if invite is None:
    session.add(VoteEventInvite(event_id=event_id, user_id=user_id))
  return _commit_change(session, event, user_id, "member_joined")


def leave_event(session: Session, user_id: int, event_id: int) -> list[Event]:
  event, invite = _load(session, event_id, user_id, lock=True)
  if event.owner_id == user_id:
    raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="the owner cannot leave")
  if invite is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="you are not a member")
  loses_access = event.visibility == Visibility.PRIVATE
  session.delete(invite)
  if _is_restricted(event):
    repository.delete_votes_of(session, event_id, user_id)
  _, events = _commit_change(session, event, user_id, "member_left")
  if loses_access:
    events.insert(0, AccessRevoked(event_id, user_id))
  return events


def delete_event(session: Session, user_id: int, event_id: int) -> list[Event]:
  event = _load_as_owner(session, event_id, user_id, lock=True)
  version = event.version + 1
  repository.delete_event(session, event)
  session.commit()
  return [Updated(event_id, version, "deleted"), AccessChanged(event_id)]


# ------------------------------------------------------------------ invites


def list_invites(session: Session, user_id: int, event_id: int) -> list[InviteOut]:
  _load_as_owner(session, event_id, user_id)
  return [
    InviteOut(user_id=invite.user_id, username=username)
    for invite, username in repository.list_invites(session, event_id)
  ]


def set_invite(
  session: Session, user_id: int, event_id: int, body: InviteIn
) -> tuple[InviteOut, list[Event]]:
  event = _load_as_owner(session, event_id, user_id, lock=True)
  guest = get_user_by_username(body.username, session)
  if guest is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="user not found")
  if guest.id == event.owner_id:
    raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="you are the owner")
  if repository.get_invite(session, event_id, guest.id) is None:
    session.add(VoteEventInvite(event_id=event_id, user_id=guest.id))
  result = InviteOut(user_id=guest.id, username=guest.username)
  _, events = _commit_change(session, event, user_id, "invites_changed")
  return result, events


def remove_invite(
  session: Session, user_id: int, event_id: int, guest_id: int
) -> list[Event]:
  event = _load_as_owner(session, event_id, user_id, lock=True)
  invite = repository.get_invite(session, event_id, guest_id)
  if invite is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="invite not found")
  loses_access = event.visibility == Visibility.PRIVATE
  session.delete(invite)
  if _is_restricted(event):
    repository.delete_votes_of(session, event_id, guest_id)
  _, events = _commit_change(session, event, user_id, "invites_changed")
  if loses_access:
    # First, so the removed user gets nothing more from this event.
    events.insert(0, AccessRevoked(event_id, guest_id))
  return events


# ------------------------------------------------- suggestions, votes, next


def _find_suggestion(session: Session, event_id: int, suggestion_id: int) -> Suggestion:
  suggestion = session.get(Suggestion, suggestion_id)
  if suggestion is None or suggestion.event_id != event_id:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="suggestion not found")
  return suggestion


def suggest_track(
  session: Session, user_id: int, event_id: int, body: SuggestionCreate
) -> tuple[EventDetail, list[Event]]:
  event = _load_for_vote(session, event_id, user_id)
  ranked = repository.ranked_suggestions(session, [event_id])
  if len(ranked) >= MAX_SUGGESTIONS:
    raise _conflict("too many suggestions: wait for the next round")
  wanted = body.model_dump()
  for suggestion, _ in ranked:
    if all(getattr(suggestion, key) == value for key, value in wanted.items()):
      raise _conflict("this track is already suggested")
  session.add(Suggestion(event_id=event_id, suggested_by=user_id, **wanted))
  return _commit_change(session, event, user_id, "track_suggested")


def remove_suggestion(
  session: Session, user_id: int, event_id: int, suggestion_id: int
) -> tuple[EventDetail, list[Event]]:
  event, _ = _load(session, event_id, user_id, lock=True)
  suggestion = _find_suggestion(session, event_id, suggestion_id)
  if user_id not in (event.owner_id, suggestion.suggested_by):
    raise _forbidden("only the owner or the person who suggested it can remove it")
  repository.delete_votes_for(session, suggestion_id)
  session.delete(suggestion)
  return _commit_change(session, event, user_id, "suggestion_removed")


def vote(
  session: Session, user_id: int, event_id: int, suggestion_id: int
) -> tuple[EventDetail, list[Event]]:
  """Vote for a suggestion. A second vote in the same event moves the first."""
  event = _load_for_vote(session, event_id, user_id)
  _find_suggestion(session, event_id, suggestion_id)
  existing = repository.get_vote(session, event_id, user_id)
  if existing is not None and existing.suggestion_id == suggestion_id:
    return _detail(session, event, user_id), []  # already voted: nothing changed
  if existing is None:
    session.add(Vote(event_id=event_id, user_id=user_id, suggestion_id=suggestion_id))
  else:
    existing.suggestion_id = suggestion_id
    session.add(existing)
  return _commit_change(session, event, user_id, "voted")


def unvote(
  session: Session, user_id: int, event_id: int, suggestion_id: int
) -> tuple[EventDetail, list[Event]]:
  event, _ = _load(session, event_id, user_id, lock=True)
  existing = repository.get_vote(session, event_id, user_id)
  if existing is None or existing.suggestion_id != suggestion_id:
    return _detail(session, event, user_id), []  # nothing to take back
  session.delete(existing)
  return _commit_change(session, event, user_id, "vote_removed")


def advance(
  session: Session, user_id: int, event_id: int
) -> tuple[EventDetail, list[Event]]:
  """The most voted suggestion (oldest wins a tie) becomes the playing track."""
  event = _load_as_owner(session, event_id, user_id, lock=True)
  ranked = repository.ranked_suggestions(session, [event_id])
  if not ranked:
    raise _conflict("there is nothing to play next")
  winner = ranked[0][0]
  event.now_playing_reciter_id = winner.reciter_id
  event.now_playing_moshaf_id = winner.moshaf_id
  event.now_playing_surah_number = winner.surah_number
  # Its voters can vote again for something else; the other votes stay.
  repository.delete_votes_for(session, winner.id)
  session.delete(winner)
  return _commit_change(session, event, user_id, "advanced")
