import asyncio
from contextlib import suppress
from typing import Annotated, Any

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect, status
from redis.exceptions import RedisError

from app.core.action_log import log_action
from app.modules.realtime.access import AccessChecker, get_access_checker
from app.modules.realtime.exceptions import (
  AuthenticationFailed,
  TooManyMessages,
  UnresponsiveConnection,
)
from app.modules.realtime.manager import manager
from app.modules.realtime.publisher import publish
from app.modules.realtime.service import (
  AuthenticatedUser,
  MessageLimiter,
  authenticate,
  get_session_redis,
  receive_alive,
  watch_session,
)

router = APIRouter(prefix="/ws", tags=["realtime"])
MAX_ROOM_LOG = 64


def log_socket(action: str, user: AuthenticatedUser, **fields: Any) -> None:
  log_action(f"ws.{action}", user_id=user.uid, **fields, **user.client)


@router.websocket("/echo")
async def echo(websocket: WebSocket):
  await websocket.accept()
  try:
    while True:
      data = await websocket.receive_json()
      await websocket.send_json(data)
  except WebSocketDisconnect:
    print("client left")


async def serve(
  websocket: WebSocket, user: AuthenticatedUser, checker: AccessChecker
) -> None:
  """Answer one authenticated client until it leaves."""
  limiter = MessageLimiter()
  while True:
    msg = await receive_alive(websocket)
    limiter.hit()
    kind = msg.get("type")
    room = msg.get("room")

    if kind == "heartbeat":
      await websocket.send_json({"type": "heartbeat_ack"})
    elif not isinstance(room, str) or not room:
      await websocket.send_json({"type": "error", "detail": "room is required"})
    elif kind == "join":
      # Same answer for "forbidden" and "does not exist": don't leak private rooms.
      allowed = await checker.can_view(user.uid, room)
      if allowed:
        manager.join(websocket, room)
        # Check again: access may have been removed while we were checking,
        # before this socket was in the room for the revocation to find it.
        allowed = await checker.can_view(user.uid, room)
        if not allowed:
          manager.leave(websocket, room)
      log_socket("join", user, room=room[:MAX_ROOM_LOG], allowed=allowed)
      if allowed:
        await websocket.send_json({"type": "joined", "room": room})
      else:
        await websocket.send_json({"type": "error", "detail": "cannot join this room"})
    elif kind == "leave":
      manager.leave(websocket, room)
      log_socket("leave", user, room=room[:MAX_ROOM_LOG])
      await websocket.send_json({"type": "left", "room": room})
    elif kind == "message":
      if not manager.is_member(websocket, room):
        await websocket.send_json({"type": "error", "detail": "join the room first"})
      else:
        # The fact only, not the content.
        log_socket("message", user, room=room)
        # Publish only: the subscriber broadcasts it, here and on other servers.
        envelope = {"type": "message", "room": room, "data": msg.get("data")}
        try:
          await publish(websocket.app.state.publisher, room, envelope)
        except RedisError:
          await websocket.send_json(
            {"type": "error", "detail": "message could not be delivered"}
          )
    else:
      await websocket.send_json({"type": "error", "detail": "unknown type"})


@router.websocket("/rooms")
async def rooms(
  websocket: WebSocket,
  checker: Annotated[AccessChecker, Depends(get_access_checker)],
  redis: Annotated[Any, Depends(get_session_redis)],
):
  await manager.connect(websocket)
  tasks: list[asyncio.Task] = []
  user = None
  reason = "client left"
  try:
    # Only authenticated users get past here.
    user = await authenticate(websocket, redis)
    manager.set_user(websocket, user.uid)
    log_socket("connect", user)
    await websocket.send_json({"type": "authenticated", "uid": user.uid})

    # Whichever ends first, the client or its login session, ends the connection.
    tasks = [
      asyncio.create_task(serve(websocket, user, checker)),
      asyncio.create_task(watch_session(user, redis)),
    ]
    done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    for task in done:
      task.result()  # raises what the task raised
  except WebSocketDisconnect:
    pass
  except (UnresponsiveConnection, AuthenticationFailed, TooManyMessages) as exc:
    reason = str(exc)
    # The socket may already be dead (heartbeat timeout): don't let that raise.
    with suppress(Exception):
      await websocket.send_json({"type": "error", "detail": reason})
      await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
  finally:
    manager.disconnect(websocket)
    for task in tasks:
      task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    if user is None:
      log_action("ws.connect_refused", reason=reason)
    else:
      log_socket("disconnect", user, reason=reason)
