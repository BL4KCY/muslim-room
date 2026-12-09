import json

from redis.asyncio import Redis

from app.core.config import get_settings

CHANNEL_PREFIX = "room:"
TIMEOUT_SECONDS = 2
ACCESS_REVOKED = "access.revoked"
ACCESS_CHANGED = "access.changed"


def create_publisher() -> Redis:
  # Short timeouts: a sender should get an error, not wait forever on a dead Redis.
  return Redis.from_url(
    get_settings().redis_url,
    socket_connect_timeout=TIMEOUT_SECONDS,
    socket_timeout=TIMEOUT_SECONDS,
  )


async def publish(client: Redis, room: str, envelope: dict) -> None:
  """Send an event to every app process that is subscribed."""
  await client.publish(f"{CHANNEL_PREFIX}{room}", json.dumps(envelope))


async def publish_access_revoked(client: Redis, room: str, user_id: int) -> None:
  """Call this after the user's access has been removed in the database."""
  envelope = {"type": ACCESS_REVOKED, "room": room, "data": {"user_id": user_id}}
  await publish(client, room, envelope)


async def publish_access_changed(client: Redis, room: str) -> None:
  """Ask every server to re-check everyone who is in this room."""
  await publish(client, room, {"type": ACCESS_CHANGED, "room": room, "data": {}})
