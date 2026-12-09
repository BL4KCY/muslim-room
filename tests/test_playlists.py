import asyncio
import json

import pytest
from sqlmodel import Session

from app.app import app
from app.core.security import create_access_token
from app.modules.playlists import repository
from app.modules.playlists.access import DbAccessChecker
from app.modules.playlists.events import get_publisher
from app.modules.playlists.music import TrackSource, get_music_catalog
from app.modules.users.model import User
from app.modules.users.types import JoinMethod


class FakePublisher:
  def __init__(self) -> None:
    self.sent: list[dict] = []

  async def publish(self, channel: str, message: str) -> None:
    self.sent.append(json.loads(message))


class FakeCatalog:
  async def resolve(self, reciter_id, moshaf_id, surah_number) -> TrackSource:
    return TrackSource(
      title=f"Surah {surah_number}",
      reciter_name="Reciter",
      audio_url=f"https://server.mp3quran.net/x/{surah_number:03d}.mp3",
    )


@pytest.fixture
def publisher(client):
  fake = FakePublisher()
  app.dependency_overrides[get_publisher] = lambda: fake
  app.dependency_overrides[get_music_catalog] = FakeCatalog
  return fake


@pytest.fixture
def users(session) -> dict[str, dict]:
  """name -> {"id": ..., "headers": ...} for alice, bob and carol."""
  result = {}
  for name in ("alice", "bob", "carol"):
    user = User(
      username=name,
      email=f"{name}@example.com",
      fullname=f"{name.title()} Tester",
      is_verified=True,
      join_method=JoinMethod.PASSWORD_OAUTH,
    )
    session.add(user)
    session.commit()
    token = create_access_token({"sub": name, "uid": user.id, "scopes": ["me"]})
    result[name] = {"id": user.id, "headers": {"Authorization": f"Bearer {token}"}}
  return result


URL = "/api/v1/playlists"


def make(client, users, **fields) -> int:
  response = client.post(
    URL, json={"name": "Morning", **fields}, headers=users["alice"]["headers"]
  )
  assert response.status_code == 201, response.text
  return response.json()["id"]


def add(client, users, playlist_id, who="alice", surah=1):
  return client.post(
    f"{URL}/{playlist_id}/tracks",
    json={"reciter_id": 1, "moshaf_id": 1, "surah_number": surah},
    headers=users[who]["headers"],
  )


def invite(client, users, playlist_id, name, can_edit):
  return client.put(
    f"{URL}/{playlist_id}/invites",
    json={"username": name, "can_edit": can_edit},
    headers=users["alice"]["headers"],
  )


def surahs(response) -> list[int]:
  return [track["surah_number"] for track in response.json()["tracks"]]


def test_requires_login(client, publisher):
  assert client.get(URL).status_code == 401


def test_defaults_are_public_and_everyone_edits(client, users, publisher):
  playlist_id = make(client, users)
  body = client.get(f"{URL}/{playlist_id}", headers=users["bob"]["headers"]).json()
  assert (body["visibility"], body["edit_license"]) == ("public", "everyone")
  assert body["can_edit"] and not body["is_owner"]
  assert add(client, users, playlist_id, "bob").status_code == 200


@pytest.mark.parametrize(
  ("visibility", "license_", "guest", "view", "edit"),
  [
    ("public", "everyone", None, True, True),
    ("public", "invited", None, True, False),
    ("public", "invited", False, True, False),
    ("public", "invited", True, True, True),
    ("private", "everyone", None, False, False),
    ("private", "everyone", False, True, True),
    ("private", "invited", None, False, False),
    ("private", "invited", False, True, False),
    ("private", "invited", True, True, True),
  ],
)
def test_permission_matrix(
  client, users, publisher, visibility, license_, guest, view, edit
):
  playlist_id = make(client, users, visibility=visibility, edit_license=license_)
  if guest is not None:
    assert invite(client, users, playlist_id, "bob", guest).status_code == 200
  headers = users["bob"]["headers"]

  assert client.get(f"{URL}/{playlist_id}", headers=headers).status_code == (
    200 if view else 404
  )
  listed = [item["id"] for item in client.get(URL, headers=headers).json()]
  assert (playlist_id in listed) is view
  expected = 200 if edit else 403 if view else 404
  assert add(client, users, playlist_id, "bob").status_code == expected


def test_only_owner_manages(client, users, publisher):
  playlist_id = make(client, users)
  headers = users["bob"]["headers"]
  url = f"{URL}/{playlist_id}"
  assert client.patch(url, json={"name": "x"}, headers=headers).status_code == 403
  assert client.delete(url, headers=headers).status_code == 403
  assert client.get(f"{url}/invites", headers=headers).status_code == 403
  response = client.put(f"{url}/invites", json={"username": "carol"}, headers=headers)
  assert response.status_code == 403


def test_add_move_remove_and_versions(client, users, publisher):
  playlist_id = make(client, users)
  for number in (1, 2, 3):
    response = add(client, users, playlist_id, surah=number)
  first, second, third = (t["id"] for t in response.json()["tracks"])
  headers = users["alice"]["headers"]
  base = f"{URL}/{playlist_id}/tracks"

  def move(track, after):
    return client.post(
      f"{base}/{track}/move", json={"after_track_id": after}, headers=headers
    )

  assert surahs(move(third, None)) == [3, 1, 2]
  assert surahs(move(third, second)) == [1, 2, 3]
  assert surahs(move(first, second)) == [2, 1, 3]
  assert move(first, first).status_code == 409
  assert move(first, 9999).status_code == 409
  assert move(9999, None).status_code == 404

  response = client.delete(f"{base}/{second}", headers=headers)
  assert surahs(response) == [1, 3]
  # 3 adds + 3 moves + 1 removal; failed requests change nothing.
  assert response.json()["version"] == 7
  assert [event["version"] for event in publisher.sent] == list(range(1, 8))


def test_positions_are_renumbered_when_gaps_run_out(client, users, publisher):
  playlist_id = make(client, users)
  for number in (1, 2, 3):
    response = add(client, users, playlist_id, surah=number)
  ids = [t["id"] for t in response.json()["tracks"]]
  headers = users["alice"]["headers"]
  # Keep squeezing a track into the same gap, far more times than it can halve.
  for step in range(30):
    response = client.post(
      f"{URL}/{playlist_id}/tracks/{ids[2 - step % 2]}/move",
      json={"after_track_id": ids[0]},
      headers=headers,
    )
    assert response.status_code == 200
    positions = [t["position"] for t in response.json()["tracks"]]
    assert len(set(positions)) == 3 and min(positions) > 0
    assert response.json()["tracks"][1]["id"] == ids[2 - step % 2]


def test_access_events(client, users, publisher):
  playlist_id = make(client, users)
  headers = users["alice"]["headers"]
  url = f"{URL}/{playlist_id}"

  # Removing an invite from a public playlist takes no access away.
  invite(client, users, playlist_id, "bob", True)
  client.delete(f"{url}/invites/{users['bob']['id']}", headers=headers)
  assert {event["type"] for event in publisher.sent} == {"playlist.updated"}

  publisher.sent.clear()
  client.patch(url, json={"visibility": "private"}, headers=headers)
  assert [e["type"] for e in publisher.sent] == ["playlist.updated", "access.changed"]

  invite(client, users, playlist_id, "bob", False)
  publisher.sent.clear()
  client.delete(f"{url}/invites/{users['bob']['id']}", headers=headers)
  assert [e["type"] for e in publisher.sent] == ["access.revoked", "playlist.updated"]

  publisher.sent.clear()
  assert client.delete(url, headers=headers).status_code == 204
  assert [e["type"] for e in publisher.sent] == ["playlist.updated", "access.changed"]
  assert client.get(url, headers=headers).status_code == 404


def test_invite_errors(client, users, publisher):
  playlist_id = make(client, users)
  assert invite(client, users, playlist_id, "nobody", True).status_code == 404
  assert invite(client, users, playlist_id, "alice", True).status_code == 400


def test_client_cannot_choose_the_audio_url(client, users, publisher):
  playlist_id = make(client, users)
  response = client.post(
    f"{URL}/{playlist_id}/tracks",
    json={
      "reciter_id": 1,
      "moshaf_id": 1,
      "surah_number": 1,
      "audio_url": "https://evil.example/x.mp3",
    },
    headers=users["alice"]["headers"],
  )
  assert response.json()["tracks"][0]["audio_url"].startswith(
    "https://server.mp3quran.net/"
  )


def test_db_access_checker(client, users, publisher, engine, session):
  playlist_id = make(client, users, visibility="private")
  invite(client, users, playlist_id, "bob", False)
  checker = DbAccessChecker(lambda: Session(engine))

  def can(name, room):
    return asyncio.run(checker.can_view(users[name]["id"], room))

  assert repository.get_playlist(session, playlist_id) is not None
  assert can("alice", f"playlist:{playlist_id}")
  assert can("bob", f"playlist:{playlist_id}")
  assert not can("carol", f"playlist:{playlist_id}")
  for room in ("playlist:999", "playlist:0" + str(playlist_id), "event:1", "x"):
    assert not can("alice", room)


def test_test_page_is_served(client):
  assert "Playlist test page" in client.get("/api/v1/playlist-test").text
