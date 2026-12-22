"""Action logs: one JSON object per line, for every request and client action.

Never pass passwords, tokens or verification codes to `log_action`. Values sent by
the client (platform, device...) are untrusted: useful for support, never as proof.
"""

import json
import logging
import re
import secrets
import time
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from fastapi import Request

logger = logging.getLogger("app.actions")
MAX_CLIENT_VALUE = 64
REQUEST_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")


class HideQueryString(logging.Filter):
  """Uvicorn logs full URLs, and ours can carry verification and OAuth codes."""

  def filter(self, record: logging.LogRecord) -> bool:
    # uvicorn.access arguments: client, method, path, HTTP version, status
    if isinstance(record.args, tuple) and len(record.args) == 5:
      client, method, path, version, status = record.args
      record.args = (client, method, str(path).partition("?")[0], version, status)
    return True


def setup_action_log() -> None:
  if logger.handlers:
    return
  handler = logging.StreamHandler()
  handler.setFormatter(logging.Formatter("%(message)s"))
  logger.addHandler(handler)
  logger.setLevel(logging.INFO)
  logger.propagate = False
  logging.getLogger("uvicorn.access").addFilter(HideQueryString())


def log_action(action: str, **fields: Any) -> None:
  entry = {"time": datetime.now(UTC).isoformat(), "action": action, **fields}
  # json.dumps escapes line breaks, so a client cannot forge extra log lines.
  logger.info(json.dumps(entry, default=str))


def _clean(value: Any) -> str | None:
  return value[:MAX_CLIENT_VALUE] if isinstance(value, str) and value else None


def client_info(source: Mapping[str, Any]) -> dict[str, str | None]:
  """Client metadata from HTTP headers."""
  return {
    "platform": _clean(source.get("x-platform")),
    "device": _clean(source.get("x-device")),
    "app_version": _clean(source.get("x-app-version")),
  }


def socket_client_info(source: Any) -> dict[str, str | None]:
  """The same metadata from a WebSocket auth message (browsers can't set headers)."""
  data = source if isinstance(source, dict) else {}
  return {key: _clean(data.get(key)) for key in ("platform", "device", "app_version")}


async def log_requests(request: Request, call_next):
  started = time.perf_counter()
  sent_id = request.headers.get("x-request-id", "")
  request_id = sent_id if REQUEST_ID.fullmatch(sent_id) else secrets.token_hex(8)
  status = 500  # what the client gets if the handler raises
  try:
    response = await call_next(request)
    status = response.status_code
    response.headers["X-Request-Id"] = request_id
    return response
  finally:
    endpoint = request.scope.get("endpoint")
    log_action(
      getattr(endpoint, "__name__", "unknown"),
      method=request.method,
      # The path only: query strings can carry codes.
      path=request.url.path,
      status=status,
      duration_ms=round((time.perf_counter() - started) * 1000),
      # Set by get_current_user and by login.
      user_id=getattr(request.state, "user_id", None),
      ip=request.client.host if request.client else None,
      request_id=request_id,
      **client_info(request.headers),
    )
