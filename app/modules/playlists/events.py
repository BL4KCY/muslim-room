"""Events sent to the realtime gateway. Publish only AFTER the commit."""

import logging
from dataclasses import dataclass

from fastapi import Request
from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.modules.realtime.publisher import (
  publish,
  publish_access_changed,
  publish_access_revoked,
)

logger = logging.getLogger("playlists.events")


@dataclass(frozen=True)
class Updated:
  playlist_id: int
  version: int
  action: str


@dataclass(frozen=True)
class AccessRevoked:
  playlist_id: int
  user_id: int


@dataclass(frozen=True)
class AccessChanged:
  """Many users may have lost access: every server re-checks the room."""

  playlist_id: int


Event = Updated | AccessRevoked | AccessChanged


def get_publisher(request: Request) -> Redis:
  return request.app.state.publisher


def room_name(playlist_id: int) -> str:
  return f"playlist:{playlist_id}"


async def announce(publisher: Redis, events: list[Event]) -> None:
  for event in events:
    room = room_name(event.playlist_id)
    try:
      match event:
        case Updated():
          envelope = {
            "type": "playlist.updated",
            "room": room,
            "version": event.version,
            "data": {"action": event.action},
          }
          await publish(publisher, room, envelope)
        case AccessRevoked():
          await publish_access_revoked(publisher, room, event.user_id)
        case AccessChanged():
          await publish_access_changed(publisher, room)
    except RedisError:
      # The change is already saved, so the request must not report failure.
      logger.exception("could not publish %s", event)
