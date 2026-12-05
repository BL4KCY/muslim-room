from typing import Protocol


class AccessChecker(Protocol):
  """Answers one question: may this user view this room?"""

  async def can_view(self, user_id: int, room: str) -> bool: ...
