from sqlmodel import Session, case, col, delete, func, or_, select

from app.modules.playlists.model import (
  Playlist,
  PlaylistFavourite,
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


def get_favourite(session: Session, playlist_id: int, user_id: int):
  return session.get(PlaylistFavourite, (playlist_id, user_id))


def favourite_ids(session: Session, user_id: int) -> set[int]:
  statement = select(PlaylistFavourite.playlist_id).where(
    PlaylistFavourite.user_id == user_id
  )
  return set(session.exec(statement).all())


def invite_counts(session: Session, playlist_ids: list[int]) -> dict[int, int]:
  """playlist id -> number of invited users, in one query."""
  if not playlist_ids:
    return {}
  statement = (
    select(PlaylistInvite.playlist_id, func.count())
    .where(col(PlaylistInvite.playlist_id).in_(playlist_ids))
    .group_by(col(PlaylistInvite.playlist_id))
  )
  return dict(session.exec(statement).all())


def list_visible(session: Session, user_id: int) -> list[Playlist]:
  invited = select(PlaylistInvite.playlist_id).where(PlaylistInvite.user_id == user_id)
  favourites = select(PlaylistFavourite.playlist_id).where(
    PlaylistFavourite.user_id == user_id
  )
  # Your favourites first, then private playlists, then public; newest first.
  tier = case(
    (col(Playlist.id).in_(favourites), 0),
    (Playlist.visibility == Visibility.PRIVATE, 1),
    else_=2,
  )
  statement = (
    select(Playlist)
    .where(
      or_(
        Playlist.visibility == Visibility.PUBLIC,
        Playlist.owner_id == user_id,
        col(Playlist.id).in_(invited),
      )
    )
    .order_by(tier, col(Playlist.created_at).desc(), col(Playlist.id).desc())
  )
  return list(session.exec(statement).all())


def list_tracks(session: Session, playlist_id: int) -> list[PlaylistTrack]:
  statement = (
    select(PlaylistTrack)
    .where(PlaylistTrack.playlist_id == playlist_id)
    .order_by(col(PlaylistTrack.position), col(PlaylistTrack.id))
  )
  return list(session.exec(statement).all())


def usernames(session: Session, user_ids: set[int]) -> dict[int, str]:
  """user id -> username, in one query."""
  if not user_ids:
    return {}
  statement = select(User.id, User.username).where(col(User.id).in_(user_ids))
  return dict(session.exec(statement).all())


def list_invites(session: Session, playlist_id: int):
  statement = (
    select(PlaylistInvite, User.username)
    .join(User, col(User.id) == col(PlaylistInvite.user_id))
    .where(PlaylistInvite.playlist_id == playlist_id)
    .order_by(col(PlaylistInvite.user_id))
  )
  return list(session.exec(statement).all())


def delete_playlist(session: Session, playlist: Playlist) -> None:
  for model in (PlaylistTrack, PlaylistInvite, PlaylistFavourite):
    session.exec(delete(model).where(col(model.playlist_id) == playlist.id))
  session.delete(playlist)
