from sqlmodel import Session, and_, case, col, delete, func, or_, select

from app.modules.playlists.repository import usernames  # noqa: F401
from app.modules.trackvote.model import (
  Suggestion,
  Visibility,
  Vote,
  VoteEvent,
  VoteEventInvite,
)
from app.modules.users.model import User
from app.modules.users.types import City


def get_event(
  session: Session, event_id: int, *, lock: bool = False
) -> VoteEvent | None:
  statement = select(VoteEvent).where(VoteEvent.id == event_id)
  if lock:
    # SELECT ... FOR UPDATE: other writers of this event wait until we commit.
    statement = statement.with_for_update()
  return session.exec(statement).first()


def get_invite(session: Session, event_id: int, user_id: int):
  return session.get(VoteEventInvite, (event_id, user_id))


def member_ids(session: Session, user_id: int) -> set[int]:
  """Events this user was invited to or joined (not the ones they own)."""
  statement = select(VoteEventInvite.event_id).where(VoteEventInvite.user_id == user_id)
  return set(session.exec(statement).all())


def invite_counts(session: Session, event_ids: list[int]) -> dict[int, int]:
  """event id -> number of invited users, in one query."""
  if not event_ids:
    return {}
  statement = (
    select(VoteEventInvite.event_id, func.count())
    .where(col(VoteEventInvite.event_id).in_(event_ids))
    .group_by(col(VoteEventInvite.event_id))
  )
  return dict(session.exec(statement).all())


def list_visible(session: Session, user_id: int) -> list[VoteEvent]:
  invited = select(VoteEventInvite.event_id).where(VoteEventInvite.user_id == user_id)
  user = session.get(User, user_id)
  user_city = user.city if user is not None else None
  # Events you own or belong to first, then the others; newest first.
  tier = case(
    (VoteEvent.owner_id == user_id, 0),
    (col(VoteEvent.id).in_(invited), 0),
    else_=1,
  )
  # City filter: GLOBAL events are visible to everyone; city-restricted events
  # only to users from that city. The owner always bypasses the city filter.
  if user_city is not None:
    city_filter = or_(VoteEvent.city == City.GLOBAL, VoteEvent.city == user_city)
  else:
    city_filter = VoteEvent.city == City.GLOBAL
  statement = (
    select(VoteEvent)
    .where(
      or_(
        VoteEvent.owner_id == user_id,
        and_(
          or_(
            VoteEvent.visibility == Visibility.PUBLIC,
            col(VoteEvent.id).in_(invited),
          ),
          city_filter,
        ),
      )
    )
    .order_by(tier, col(VoteEvent.created_at).desc(), col(VoteEvent.id).desc())
  )
  return list(session.exec(statement).all())


def ranked_suggestions(
  session: Session, event_ids: list[int]
) -> list[tuple[Suggestion, int]]:
  """(suggestion, votes) for these events: most votes first, then oldest.

  The count is computed here every time, never stored, so it cannot drift.
  """
  if not event_ids:
    return []
  votes = func.count(col(Vote.user_id))
  statement = (
    select(Suggestion, votes)
    .outerjoin(Vote, col(Vote.suggestion_id) == col(Suggestion.id))
    .where(col(Suggestion.event_id).in_(event_ids))
    .group_by(col(Suggestion.id))
    .order_by(votes.desc(), col(Suggestion.created_at), col(Suggestion.id))
  )
  return [(suggestion, count) for suggestion, count in session.exec(statement).all()]


def get_vote(session: Session, event_id: int, user_id: int) -> Vote | None:
  return session.get(Vote, (event_id, user_id))


def user_votes(session: Session, user_id: int, event_ids: list[int]) -> dict[int, int]:
  """event id -> suggestion id this user voted for."""
  if not event_ids:
    return {}
  statement = select(Vote.event_id, Vote.suggestion_id).where(
    Vote.user_id == user_id, col(Vote.event_id).in_(event_ids)
  )
  return dict(session.exec(statement).all())


def suggestion_count(session: Session, event_id: int) -> int:
  statement = select(func.count()).where(Suggestion.event_id == event_id)
  return session.exec(statement).one()


def list_invites(session: Session, event_id: int):
  statement = (
    select(VoteEventInvite, User.username)
    .join(User, col(User.id) == col(VoteEventInvite.user_id))
    .where(VoteEventInvite.event_id == event_id)
    .order_by(col(VoteEventInvite.user_id))
  )
  return list(session.exec(statement).all())


def delete_votes_of(session: Session, event_id: int, user_id: int) -> None:
  session.exec(
    delete(Vote).where(col(Vote.event_id) == event_id, col(Vote.user_id) == user_id)
  )


def delete_votes_of_outsiders(session: Session, event: VoteEvent) -> None:
  """Drop votes of people who may no longer vote (event became restricted)."""
  members = select(VoteEventInvite.user_id).where(VoteEventInvite.event_id == event.id)
  session.exec(
    delete(Vote).where(
      col(Vote.event_id) == event.id,
      col(Vote.user_id) != event.owner_id,
      col(Vote.user_id).not_in(members),
    )
  )


def delete_votes_for(session: Session, suggestion_id: int) -> None:
  session.exec(delete(Vote).where(col(Vote.suggestion_id) == suggestion_id))


def delete_event(session: Session, event: VoteEvent) -> None:
  for model in (Vote, Suggestion, VoteEventInvite):
    session.exec(delete(model).where(col(model.event_id) == event.id))
  session.delete(event)
