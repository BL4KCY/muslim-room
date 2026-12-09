from dataclasses import dataclass, field

from app.modules.playlists.access import DbAccessChecker
from app.modules.realtime.access_protocol import AccessChecker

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


_checker = DbAccessChecker()


def get_access_checker() -> AccessChecker:
  return _checker
