from dataclasses import dataclass, field

from app.modules.playlists.access import DbAccessChecker
from app.modules.realtime.access_protocol import AccessChecker
from app.modules.trackvote.access import DbAccessChecker as TrackVoteAccessChecker

__all__ = ["AccessChecker", "FakeAccessChecker", "get_access_checker"]


@dataclass
class FakePlaylist:
  owner_id: int
  is_public: bool
  invited: set[int] = field(default_factory=set)


def _default_playlists() -> dict[int, FakePlaylist]:
  # Pretend ids: 1 = alice, 2 = bob, 3 = carol.
  return {
    1: FakePlaylist(owner_id=1, is_public=True),
    2: FakePlaylist(owner_id=1, is_public=False, invited={3}),
    3: FakePlaylist(owner_id=2, is_public=False),
  }


class FakeAccessChecker:
  """In-memory rules, handy for tests and for trying the gateway alone."""

  def __init__(self, playlists: dict[int, FakePlaylist] | None = None):
    self.playlists = _default_playlists() if playlists is None else playlists

  async def can_view(self, user_id: int, room: str) -> bool:
    kind, _, ident = room.partition(":")
    # Deny by default: only "playlist:<number>" is understood for now.
    if kind != "playlist" or not ident.isdigit():
      return False
    playlist = self.playlists.get(int(ident))
    if playlist is None:
      return False
    return (
      playlist.is_public or user_id == playlist.owner_id or user_id in playlist.invited
    )


class RoutingAccessChecker:
  """Sends each room to the checker that understands its prefix."""

  def __init__(self, checkers: dict[str, AccessChecker]):
    self.checkers = checkers

  async def can_view(self, user_id: int, room: str) -> bool:
    checker = self.checkers.get(room.partition(":")[0])
    # Deny by default: unknown kinds of room are never allowed.
    return checker is not None and await checker.can_view(user_id, room)


_checker = RoutingAccessChecker(
  {"playlist": DbAccessChecker(), "trackvote": TrackVoteAccessChecker()}
)


def get_access_checker() -> AccessChecker:
  return _checker
