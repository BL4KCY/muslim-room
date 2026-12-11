"""Playlist rules and transactions.

Every change follows the same steps: lock the playlist row, check permission,
apply the change, raise the version, commit. The caller publishes the returned
events afterwards.
"""

from fastapi import HTTPException, status
from sqlmodel import Session

from app.modules.playlists import permissions, repository
from app.modules.playlists.events import AccessChanged, AccessRevoked, Event, Updated
from app.modules.playlists.model import (
  Playlist,
  PlaylistInvite,
  PlaylistTrack,
  Visibility,
)
from app.modules.playlists.quran import TrackSource
from app.modules.playlists.schema import (
  InviteIn,
  InviteOut,
  PlaylistCreate,
  PlaylistDetail,
  PlaylistSummary,
  PlaylistUpdate,
  TrackCreate,
  TrackOut,
)
from app.modules.users.service import get_user_by_username

POSITION_GAP = 1024
MAX_TRACKS = 500


def _not_found() -> HTTPException:
  # Same answer for "missing" and "private": don't leak private playlists.
  return HTTPException(status.HTTP_404_NOT_FOUND, detail="playlist not found")


def _forbidden(detail: str) -> HTTPException:
  return HTTPException(status.HTTP_403_FORBIDDEN, detail=detail)


def _load(
  session: Session, playlist_id: int, user_id: int, *, lock: bool = False
) -> tuple[Playlist, PlaylistInvite | None]:
  playlist = repository.get_playlist(session, playlist_id, lock=lock)
  if playlist is None:
    raise _not_found()
  invite = repository.get_invite(session, playlist_id, user_id)
  if not permissions.can_view(playlist, invite, user_id):
    raise _not_found()
  return playlist, invite


def _load_for_edit(session: Session, playlist_id: int, user_id: int) -> Playlist:
  playlist, invite = _load(session, playlist_id, user_id, lock=True)
  if not permissions.can_edit(playlist, invite, user_id):
    raise _forbidden("you cannot edit this playlist")
  return playlist


def _load_as_owner(
  session: Session, playlist_id: int, user_id: int, *, lock: bool = False
) -> Playlist:
  playlist, _ = _load(session, playlist_id, user_id, lock=lock)
  if playlist.owner_id != user_id:
    raise _forbidden("only the owner can do this")
  return playlist


def _detail(session: Session, playlist: Playlist, user_id: int) -> PlaylistDetail:
  invite = repository.get_invite(session, playlist.id, user_id)
  tracks = repository.list_tracks(session, playlist.id)
  summary = PlaylistSummary.model_validate(playlist).model_dump()
  summary["is_member"] = playlist.owner_id == user_id or invite is not None
  names = repository.usernames(
    session, {track.added_by for track in tracks if track.added_by is not None}
  )
  counts = repository.invite_counts(session, [playlist.id])
  summary["member_count"] = 1 + counts.get(playlist.id, 0)
  return PlaylistDetail(
    **summary,
    is_owner=playlist.owner_id == user_id,
    can_edit=permissions.can_edit(playlist, invite, user_id),
    tracks=[
      TrackOut.model_validate(track).model_copy(
        update={"added_by_username": names.get(track.added_by)}
      )
      for track in tracks
    ],
  )


def _commit_change(
  session: Session, playlist: Playlist, user_id: int, action: str
) -> tuple[PlaylistDetail, list[Event]]:
  playlist.version += 1
  session.add(playlist)
  session.flush()
  # Build the answer while we still hold the lock, so it matches this version.
  detail = _detail(session, playlist, user_id)
  session.commit()
  return detail, [Updated(detail.id, detail.version, action)]


# ---------------------------------------------------------------- playlists


def create_playlist(
  session: Session, user_id: int, body: PlaylistCreate
) -> PlaylistDetail:
  playlist = Playlist(owner_id=user_id, **body.model_dump())
  session.add(playlist)
  session.flush()
  detail = _detail(session, playlist, user_id)
  session.commit()
  return detail


def list_playlists(session: Session, user_id: int) -> list[PlaylistSummary]:
  members = repository.member_ids(session, user_id)
  playlists = repository.list_visible(session, user_id)
  counts = repository.invite_counts(session, [playlist.id for playlist in playlists])
  return [
    PlaylistSummary.model_validate(playlist).model_copy(
      update={
        "is_member": playlist.owner_id == user_id or playlist.id in members,
        "member_count": 1 + counts.get(playlist.id, 0),
      }
    )
    for playlist in playlists
  ]


def get_playlist(session: Session, user_id: int, playlist_id: int) -> PlaylistDetail:
  playlist, _ = _load(session, playlist_id, user_id)
  return _detail(session, playlist, user_id)


def update_playlist(
  session: Session, user_id: int, playlist_id: int, body: PlaylistUpdate
) -> tuple[PlaylistDetail, list[Event]]:
  playlist = _load_as_owner(session, playlist_id, user_id, lock=True)
  was_public = playlist.visibility == Visibility.PUBLIC
  playlist.sqlmodel_update(body.model_dump(exclude_none=True))
  became_private = was_public and playlist.visibility == Visibility.PRIVATE
  detail, events = _commit_change(session, playlist, user_id, "settings_changed")
  if became_private:
    events.append(AccessChanged(playlist_id))
  return detail, events


def join_playlist(
  session: Session, user_id: int, playlist_id: int
) -> tuple[PlaylistDetail, list[Event]]:
  """Become a member of a playlist you can see. Stored as a plain invite."""
  playlist, invite = _load(session, playlist_id, user_id, lock=True)
  if playlist.owner_id == user_id:
    raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="you are the owner")
  if invite is None:
    session.add(PlaylistInvite(playlist_id=playlist_id, user_id=user_id))
  return _commit_change(session, playlist, user_id, "member_joined")


def leave_playlist(session: Session, user_id: int, playlist_id: int) -> list[Event]:
  playlist, invite = _load(session, playlist_id, user_id, lock=True)
  if playlist.owner_id == user_id:
    raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="the owner cannot leave")
  if invite is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="you are not a member")
  loses_access = playlist.visibility == Visibility.PRIVATE
  session.delete(invite)
  _, events = _commit_change(session, playlist, user_id, "member_left")
  if loses_access:
    events.insert(0, AccessRevoked(playlist_id, user_id))
  return events


def delete_playlist(session: Session, user_id: int, playlist_id: int) -> list[Event]:
  playlist = _load_as_owner(session, playlist_id, user_id, lock=True)
  version = playlist.version + 1
  repository.delete_playlist(session, playlist)
  session.commit()
  return [Updated(playlist_id, version, "deleted"), AccessChanged(playlist_id)]


# ---------------------------------------------------------------- invites


def list_invites(session: Session, user_id: int, playlist_id: int) -> list[InviteOut]:
  _load_as_owner(session, playlist_id, user_id)
  return [
    InviteOut(user_id=invite.user_id, username=username, can_edit=invite.can_edit)
    for invite, username in repository.list_invites(session, playlist_id)
  ]


def set_invite(
  session: Session, user_id: int, playlist_id: int, body: InviteIn
) -> tuple[InviteOut, list[Event]]:
  """Invite a user, or change the rights of an existing invitee."""
  playlist = _load_as_owner(session, playlist_id, user_id, lock=True)
  guest = get_user_by_username(body.username, session)
  if guest is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="user not found")
  if guest.id == playlist.owner_id:
    raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="you are the owner")

  invite = repository.get_invite(session, playlist_id, guest.id)
  if invite is None:
    invite = PlaylistInvite(playlist_id=playlist_id, user_id=guest.id)
  invite.can_edit = body.can_edit
  session.add(invite)
  result = InviteOut(user_id=guest.id, username=guest.username, can_edit=body.can_edit)
  _, events = _commit_change(session, playlist, user_id, "invites_changed")
  return result, events


def remove_invite(
  session: Session, user_id: int, playlist_id: int, guest_id: int
) -> list[Event]:
  playlist = _load_as_owner(session, playlist_id, user_id, lock=True)
  invite = repository.get_invite(session, playlist_id, guest_id)
  if invite is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="invite not found")
  loses_access = playlist.visibility == Visibility.PRIVATE
  session.delete(invite)
  _, events = _commit_change(session, playlist, user_id, "invites_changed")
  if loses_access:
    # First, so the removed user gets nothing more from this playlist.
    events.insert(0, AccessRevoked(playlist_id, guest_id))
  return events


# ---------------------------------------------------------------- tracks


def add_track(
  session: Session,
  user_id: int,
  playlist_id: int,
  body: TrackCreate,
  source: TrackSource,
) -> tuple[PlaylistDetail, list[Event]]:
  playlist = _load_for_edit(session, playlist_id, user_id)
  tracks = repository.list_tracks(session, playlist_id)
  if len(tracks) >= MAX_TRACKS:
    raise HTTPException(status.HTTP_409_CONFLICT, detail="playlist is full")
  last = tracks[-1].position if tracks else 0
  session.add(
    PlaylistTrack(
      playlist_id=playlist_id,
      added_by=user_id,
      position=last + POSITION_GAP,
      **body.model_dump(),
      **source.model_dump(),
    )
  )
  return _commit_change(session, playlist, user_id, "track_added")


def _find_track(tracks: list[PlaylistTrack], track_id: int) -> PlaylistTrack:
  for track in tracks:
    if track.id == track_id:
      return track
  raise HTTPException(status.HTTP_404_NOT_FOUND, detail="track not found")


def remove_track(
  session: Session, user_id: int, playlist_id: int, track_id: int
) -> tuple[PlaylistDetail, list[Event]]:
  playlist = _load_for_edit(session, playlist_id, user_id)
  session.delete(_find_track(repository.list_tracks(session, playlist_id), track_id))
  return _commit_change(session, playlist, user_id, "track_removed")


def _slot(others: list[PlaylistTrack], index: int) -> tuple[int, int]:
  """Positions just before and after the place where a track goes."""
  previous = others[index - 1].position if index > 0 else 0
  if index < len(others):
    return previous, others[index].position
  return previous, previous + 2 * POSITION_GAP


def move_track(
  session: Session,
  user_id: int,
  playlist_id: int,
  track_id: int,
  after_track_id: int | None,
) -> tuple[PlaylistDetail, list[Event]]:
  """Put a track right after another one (or first). Indexes are never used."""
  playlist = _load_for_edit(session, playlist_id, user_id)
  tracks = repository.list_tracks(session, playlist_id)
  moved = _find_track(tracks, track_id)
  others = [track for track in tracks if track.id != track_id]

  index = 0
  if after_track_id is not None:
    ids = [track.id for track in others]
    if after_track_id not in ids:
      # Itself, or removed by someone else in the meantime.
      raise HTTPException(
        status.HTTP_409_CONFLICT, detail="the target track is not available"
      )
    index = ids.index(after_track_id) + 1

  previous, following = _slot(others, index)
  if following - previous < 2:  # no free number left between the neighbours
    for number, track in enumerate(others, start=1):
      track.position = number * POSITION_GAP
      session.add(track)
    previous, following = _slot(others, index)
  moved.position = (previous + following) // 2
  session.add(moved)
  return _commit_change(session, playlist, user_id, "track_moved")
