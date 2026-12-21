"""AccessChecker for "trackvote:<id>" rooms: it asks the database."""

from collections.abc import Callable

from fastapi.concurrency import run_in_threadpool
from sqlmodel import Session

from app.db.database import engine
from app.modules.trackvote import permissions, repository
from app.modules.users.model import User


class DbAccessChecker:
  def __init__(self, session_factory: Callable[[], Session] | None = None):
    self.session_factory = session_factory or (lambda: Session(engine))

  async def can_view(self, user_id: int, room: str) -> bool:
    kind, _, ident = room.partition(":")
    if kind != "trackvote" or not (ident.isascii() and ident.isdigit()):
      return False
    if len(ident) > 9 or room != f"trackvote:{int(ident)}":
      return False
    return await run_in_threadpool(self._query, user_id, int(ident))

  def _query(self, user_id: int, event_id: int) -> bool:
    with self.session_factory() as session:
      event = repository.get_event(session, event_id)
      if event is None:
        return False
      invite = repository.get_invite(session, event_id, user_id)
      user = session.get(User, user_id)
      user_city = user.city if user is not None else None
      return permissions.can_view(event, invite, user_id, user_city)
