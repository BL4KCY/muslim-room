"""The real AccessChecker for the realtime gateway: it asks the database."""

from collections.abc import Callable

from fastapi.concurrency import run_in_threadpool
from sqlmodel import Session

from app.db.database import engine
from app.modules.playlists import permissions, repository


class DbAccessChecker:
  def __init__(self, session_factory: Callable[[], Session] | None = None):
    self.session_factory = session_factory or (lambda: Session(engine))

  async def can_view(self, user_id: int, room: str) -> bool:
    kind, _, ident = room.partition(":")
    # Deny by default: only "playlist:<number>" is understood for now.
    if kind != "playlist" or not (ident.isascii() and ident.isdigit()):
      return False
    if len(ident) > 9 or room != f"playlist:{int(ident)}":
      return False
    return await run_in_threadpool(self._query, user_id, int(ident))

  def _query(self, user_id: int, playlist_id: int) -> bool:
    with self.session_factory() as session:
      playlist = repository.get_playlist(session, playlist_id)
      if playlist is None:
        return False
      invite = repository.get_invite(session, playlist_id, user_id)
      return permissions.can_view(playlist, invite, user_id)
