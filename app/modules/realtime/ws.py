from contextlib import suppress
from typing import Annotated

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect, status
from redis.exceptions import RedisError

from app.modules.realtime.access import AccessChecker, get_access_checker
from app.modules.realtime.exceptions import (
  AuthenticationFailed,
  UnresponsiveConnection,
)
from app.modules.realtime.manager import manager
from app.modules.realtime.publisher import publish
from app.modules.realtime.service import authenticate, receive_alive

router = APIRouter(prefix="/ws", tags=["realtime"])


@router.websocket("/echo")
async def echo(websocket: WebSocket):
  await websocket.accept()
  try:
    while True:
      data = await websocket.receive_json()
      await websocket.send_json(data)
  except WebSocketDisconnect:
    print("client left")


@router.websocket("/rooms")
async def rooms(
  websocket: WebSocket,
  checker: Annotated[AccessChecker, Depends(get_access_checker)],
):
  await manager.connect(websocket)
  try:
    # Authenticate once, before the loop. Only authenticated users get past here.
    user = await authenticate(websocket)
    manager.set_user(websocket, user.uid)
    await websocket.send_json({"type": "authenticated", "uid": user.uid})

    while True:
      msg = await receive_alive(websocket)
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
        if allowed:
          await websocket.send_json({"type": "joined", "room": room})
        else:
          await websocket.send_json(
            {"type": "error", "detail": "cannot join this room"}
          )
      elif kind == "leave":
        manager.leave(websocket, room)
        await websocket.send_json({"type": "left", "room": room})
      elif kind == "message":
        if not manager.is_member(websocket, room):
          await websocket.send_json({"type": "error", "detail": "join the room first"})
        else:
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
  except WebSocketDisconnect:
    pass
  except (UnresponsiveConnection, AuthenticationFailed) as exc:
    # The socket may already be dead (heartbeat timeout): don't let that raise.
    with suppress(Exception):
      await websocket.send_json({"type": "error", "detail": str(exc)})
      await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
  finally:
    manager.disconnect(websocket)
