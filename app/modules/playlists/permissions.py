"""The only place that decides who may see or change a playlist."""

from app.modules.playlists.model import (
  EditLicense,
  Playlist,
  PlaylistInvite,
  Visibility,
)


def can_view(playlist: Playlist, invite: PlaylistInvite | None, user_id: int) -> bool:
  return (
    playlist.visibility == Visibility.PUBLIC
    or playlist.owner_id == user_id
    or invite is not None
  )


def can_edit(playlist: Playlist, invite: PlaylistInvite | None, user_id: int) -> bool:
  """May this user add, remove and move tracks?"""
  if playlist.owner_id == user_id:
    return True
  if not can_view(playlist, invite, user_id):
    return False
  if playlist.edit_license == EditLicense.EVERYONE:
    return True
  return invite is not None and invite.can_edit
