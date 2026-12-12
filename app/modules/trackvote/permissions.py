"""The only place that decides who may see or take part in a vote event."""

from app.modules.trackvote.model import (
  Visibility,
  VoteEvent,
  VoteEventInvite,
  VoteLicense,
)


def can_view(event: VoteEvent, invite: VoteEventInvite | None, user_id: int) -> bool:
  return (
    event.visibility == Visibility.PUBLIC
    or event.owner_id == user_id
    or invite is not None
  )


def can_vote(event: VoteEvent, invite: VoteEventInvite | None, user_id: int) -> bool:
  """May this user suggest tracks and vote?"""
  if event.owner_id == user_id:
    return True
  if not can_view(event, invite, user_id):
    return False
  if event.vote_license == VoteLicense.EVERYONE:
    return True
  return invite is not None
