#!/usr/bin/env python3
"""Publish a fake playlist event to Redis every 2 seconds.

Run from the project root:
  uv run python -m scripts.fake_publisher
"""

import json
import time

import redis

from app.core.config import get_settings

ROOM = "playlist:1"


def main() -> None:
  settings = get_settings()
  client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
  version = 1
  try:
    client.ping()  # fail early on a wrong password or a stopped server
    print("connected")
    while True:
      envelope = {
        "type": "playlist.updated",
        "room": ROOM,
        "version": version,
        "data": {"action": "track_added", "title": f"Track {version}"},
      }
      receivers = client.publish(f"room:{ROOM}", json.dumps(envelope))
      print(f"published version {version} to {receivers} subscriber(s)")
      time.sleep(2)
      version += 1
  except redis.RedisError as exc:
    print(f"Redis error: {exc}")
  except KeyboardInterrupt:
    print("stopped")
  finally:
    client.close()


if __name__ == "__main__":
  main()
