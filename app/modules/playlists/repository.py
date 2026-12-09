from sqlmodel import Session, col, delete, or_, select

from app.modules.playlists.model import (
  Playlist,
  PlaylistInvite,
  PlaylistTrack,
  Visibility,
)
from app.modules.users.model import User


def get_playlist(
  session: Session, playlist_id: int, *, lock: bool = False
) -> Playlist | None:
  statement = select(Playlist).where(Playlist.id == playlist_id)
  if lock:
    # SELECT ... FOR UPDATE: other writers of this playlist wait until we commit.
    statement = statement.with_for_update()
  return session.exec(statement).first()


def get_invite(session: Session, playlist_id: int, user_id: int):
  return session.get(PlaylistInvite, (playlist_id, user_id))


def list_visible(session: Session, user_id: int) -> list[Playlist]:
  invited = select(PlaylistInvite.playlist_id).where(PlaylistInvite.user_id == user_id)
  statement = (
    select(Playlist)
    .where(
      or_(
        Playlist.visibility == Visibility.PUBLIC,
        Playlist.owner_id == user_id,
        col(Playlist.id).in_(invited),
      )
    )
    .order_by(col(Playlist.id))
  )
  return list(session.exec(statement).all())


def list_tracks(session: Session, playlist_id: int) -> list[PlaylistTrack]:
  statement = (
    select(PlaylistTrack)
    .where(PlaylistTrack.playlist_id == playlist_id)
    .order_by(col(PlaylistTrack.position), col(PlaylistTrack.id))
  )
  return list(session.exec(statement).all())


def list_invites(session: Session, playlist_id: int):
  statement = (
    select(PlaylistInvite, User.username)
    .join(User, col(User.id) == col(PlaylistInvite.user_id))
    .where(PlaylistInvite.playlist_id == playlist_id)
    .order_by(col(PlaylistInvite.user_id))
  )
  return list(session.exec(statement).all())


def delete_playlist(session: Session, playlist: Playlist) -> None:
  for model in (PlaylistTrack, PlaylistInvite):
    session.exec(delete(model).where(col(model.playlist_id) == playlist.id))
  session.delete(playlist)
