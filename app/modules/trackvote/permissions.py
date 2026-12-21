"""The only place that decides who may see or take part in a vote event."""

from app.modules.trackvote.model import (
  Visibility,
  VoteEvent,
  VoteEventInvite,
  VoteLicense,
)
from app.modules.users.types import City


def can_view(
  event: VoteEvent,
  invite: VoteEventInvite | None,
  user_id: int,
  user_city: City | None = None,
) -> bool:
  # Owner always bypasses every restriction.
  if event.owner_id == user_id:
    return True
  # City-restricted events: only users from the same city may enter.
  if event.city != City.GLOBAL and (user_city is None or user_city != event.city):
    return False
  return event.visibility == Visibility.PUBLIC or invite is not None


def can_vote(
  event: VoteEvent,
  invite: VoteEventInvite | None,
  user_id: int,
  user_city: City | None = None,
) -> bool:
  """May this user suggest tracks and vote?"""
  if event.owner_id == user_id:
    return True
  if not can_view(event, invite, user_id, user_city):
    return False
  if event.vote_license == VoteLicense.EVERYONE:
    return True
  return invite is not None
