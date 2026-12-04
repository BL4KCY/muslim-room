from app.core.config import get_settings
from app.exceptions.credentials import (
  CredentialsException,
  FailedEmailVerificationException,
)


def test_docs_follow_debug_setting(client):
  expected = 200 if get_settings().debug else 404
  assert client.get("/docs").status_code == expected


def test_cors_allows_configured_origin(client):
  response = client.get("/openapi.json", headers={"Origin": "http://localhost:8000"})
  assert response.headers["access-control-allow-origin"] == "http://localhost:8000"


def test_error_details_do_not_leak_internal_exceptions():
  internal = RuntimeError("secret database detail")
  assert CredentialsException(internal).detail == "Could not validate credentials"
  assert (
    FailedEmailVerificationException(internal).detail
    == "Failed to send verification email"
  )
