import logging

from fastapi import WebSocket

from app.modules.realtime.access_protocol import AccessChecker

logger = logging.getLogger("realtime.manager")


class ConnectionManager:
  """Keeps track of which connections are in which rooms (in memory)."""

  def __init__(self):
    # room name -> connections in that room (used for broadcasting)
    self.rooms: dict[str, set[WebSocket]] = {}
    # connection -> rooms it joined (used to clean up on disconnect)
    self.memberships: dict[WebSocket, set[str]] = {}
    # connection -> id of the authenticated user (used to revoke access)
    self.users: dict[WebSocket, int] = {}

  async def connect(self, websocket: WebSocket) -> None:
    await websocket.accept()
    self.memberships[websocket] = set()

  def disconnect(self, websocket: WebSocket) -> None:
    # Safe to call twice: pop() returns a default the second time.
    self.users.pop(websocket, None)
    for room in self.memberships.pop(websocket, set()):
      self._remove_from_room(websocket, room)

  def set_user(self, websocket: WebSocket, user_id: int) -> None:
    self.users[websocket] = user_id

  def join(self, websocket: WebSocket, room: str) -> None:
    self.rooms.setdefault(room, set()).add(websocket)
    self.memberships[websocket].add(room)

  def leave(self, websocket: WebSocket, room: str) -> None:
    self.memberships[websocket].discard(room)
    self._remove_from_room(websocket, room)

  def is_member(self, websocket: WebSocket, room: str) -> bool:
    return room in self.memberships.get(websocket, set())

  async def broadcast(self, room: str, message: dict) -> None:
    # Iterate over a copy: disconnect() may change the set while we loop.
    for connection in list(self.rooms.get(room, ())):
      try:
        await connection.send_json(message)
      except Exception:
        # Dead socket: drop it so it doesn't stay in the room forever.
        self.disconnect(connection)

  async def revoke(self, room: str, user_id: int) -> None:
    """Remove all of a user's connections from a room and tell them."""
    targets = [ws for ws in self.rooms.get(room, ()) if self.users.get(ws) == user_id]
    # Remove them all first, so nothing is delivered to them while we notify.
    for connection in targets:
      self.leave(connection, room)
    for connection in targets:
      try:
        await connection.send_json({"type": "access_revoked", "room": room})
      except Exception:
        self.disconnect(connection)

  async def recheck(self, room: str, checker: AccessChecker) -> None:
    """Remove every member of a room who may no longer view it."""
    user_ids = {self.users[ws] for ws in self.rooms.get(room, ()) if ws in self.users}
    for user_id in user_ids:
      try:
        allowed = await checker.can_view(user_id, room)
      except Exception:
        # If we cannot check, we do not keep sending: fail closed.
        logger.exception("access check failed for user %s in %s", user_id, room)
        allowed = False
      if not allowed:
        await self.revoke(room, user_id)

  async def recheck_all(self, checker: AccessChecker) -> None:
    for room in list(self.rooms):
      await self.recheck(room, checker)

  def _remove_from_room(self, websocket: WebSocket, room: str) -> None:
    connections = self.rooms.get(room)
    if connections is None:
      return
    connections.discard(websocket)
    if not connections:
      del self.rooms[room]


manager = ConnectionManager()
