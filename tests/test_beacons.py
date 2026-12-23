import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.app import app
from app.core.security import create_access_token
from app.db.database import get_session
from app.modules.trackvote import service as trackvote_service
from app.modules.trackvote.model import VoteEvent
from app.modules.trackvote.schema import EventCreate
from app.modules.users.model import User
from app.modules.users.types import City, JoinMethod


class FakeRedis:
  def __init__(self) -> None:
    self.data: dict[str, str | bytes | int] = {}

  async def set(self, key: str, value: str, ex: int | None = None) -> None:
    self.data[key] = value

  async def get(self, key: str) -> str | bytes | None:
    return self.data.get(key)

  async def delete(self, key: str) -> None:
    self.data.pop(key, None)

  async def getdel(self, key: str) -> str | bytes | int | None:
    return self.data.pop(key, None)

  async def incr(self, key: str) -> int:
    self.data[key] = int(self.data.get(key, 0)) + 1
    return self.data[key]

  async def expire(self, key: str, seconds: int, nx: bool = False) -> None:
    pass

  async def sadd(self, key: str, *members: str) -> int:
    return len(members)

  async def srem(self, key: str, *members: str) -> int:
    return len(members)

  async def smembers(self, key: str) -> set[str | bytes]:
    return set()


@pytest.fixture
def engine():
  engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
  )
  SQLModel.metadata.create_all(engine)
  yield engine
  SQLModel.metadata.drop_all(engine)
  engine.dispose()


@pytest.fixture
def session(engine):
  with Session(engine) as session:
    yield session


@pytest.fixture
def no_email(monkeypatch):
  async def fake_send(*args, **kwargs):
    return None

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fake_send)


@pytest.fixture
def redis():
  return FakeRedis()


@pytest.fixture
def client(session, redis, no_email):
  def override_get_session():
    yield session

  app.dependency_overrides[get_session] = override_get_session
  try:
    from redis_fastapi import get_async_redis

    app.dependency_overrides[get_async_redis] = lambda: redis
  except Exception:
    pass
  with TestClient(app) as test_client:
    yield test_client
  app.dependency_overrides.clear()


def make_users(session, redis_client, names=("alice", "bob")):
  result = {}
  for name in names:
    user = User(
      username=name,
      email=f"{name}@example.com",
      fullname=f"{name.title()} Tester",
      is_verified=True,
      join_method=JoinMethod.PASSWORD_OAUTH,
    )
    session.add(user)
    session.commit()
    import uuid as _uuid

    sid = str(_uuid.uuid4())
    token = create_access_token(
      {"sub": name, "uid": user.id, "scopes": ["me"], "sid": sid}
    )
    # Seed an active backend session so get_current_user accepts the token.
    import asyncio

    asyncio.run(redis_client.set(f"muslim_room_session:{sid}", f"{user.id}:default"))
    result[name] = {
      "id": user.id,
      "headers": {"Authorization": f"Bearer {token}"},
    }
  return result


URL = "/api/v1/beacons"


def make_event(session, owner_id, name="Event", active=True):
  event = trackvote_service.create_event(session, owner_id, EventCreate(title=name))
  if not active:
    orm_event = session.get(VoteEvent, event.id)
    orm_event.is_active = False
    session.add(orm_event)
    session.commit()
  return event


def headers_for(user):
  return user["headers"]


def test_register_beacon_success(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 1,
    "minor": 2,
    "vote_event_id": event.id,
    "is_active": True,
  }
  response = client.post(URL, json=body, headers=headers_for(users["alice"]))
  assert response.status_code == 201, response.text
  data = response.json()
  assert data["uuid"] == body["uuid"]
  assert data["major"] == body["major"]
  assert data["minor"] == body["minor"]
  assert data["vote_event_id"] == event.id
  assert data["is_active"] is True
  assert data["event"]["id"] == event.id
  assert data["event"]["title"] == "Birthday"
  assert "id" in data


def test_register_duplicate_identifier_conflict(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 1,
    "minor": 2,
    "vote_event_id": event.id,
  }
  client.post(URL, json=body, headers=headers_for(users["alice"]))
  response = client.post(URL, json=body, headers=headers_for(users["alice"]))
  assert response.status_code == 409, response.text


def test_register_nonexistent_event(client, session, redis):
  users = make_users(session, redis, ["alice"])
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 1,
    "minor": 2,
    "vote_event_id": 99999,
  }
  response = client.post(URL, json=body, headers=headers_for(users["alice"]))
  assert response.status_code == 404, response.text


def test_register_not_owner_forbidden(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 1,
    "minor": 2,
    "vote_event_id": event.id,
  }
  response = client.post(URL, json=body, headers=headers_for(users["bob"]))
  assert response.status_code == 403, response.text


def test_register_invalid_major(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 70000,
    "minor": 2,
    "vote_event_id": event.id,
  }
  response = client.post(URL, json=body, headers=headers_for(users["alice"]))
  assert response.status_code == 422, response.text


def test_detect_known_active_beacon(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 1,
    "minor": 2,
    "vote_event_id": event.id,
  }
  client.post(URL, json=body, headers=headers_for(users["alice"]))
  response = client.get(
    f"{URL}/detect",
    params={"uuid": body["uuid"], "major": body["major"], "minor": body["minor"]},
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["detected"] is True
  assert data["beacon"]["uuid"] == body["uuid"]
  assert data["event"]["id"] == event.id


def test_detect_unknown_beacon(client, session, redis):
  users = make_users(session, redis, ["alice"])
  response = client.get(
    f"{URL}/detect",
    params={"uuid": "00000000-0000-0000-0000-000000000000", "major": 1, "minor": 2},
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["detected"] is False
  assert data["beacon"] is None
  assert data["event"] is None


def test_detect_inactive_beacon(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 1,
    "minor": 2,
    "vote_event_id": event.id,
    "is_active": False,
  }
  client.post(URL, json=body, headers=headers_for(users["alice"]))
  response = client.get(
    f"{URL}/detect",
    params={"uuid": body["uuid"], "major": body["major"], "minor": body["minor"]},
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["detected"] is False


def test_detect_inactive_event(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday", active=False)
  body = {
    "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
    "major": 1,
    "minor": 2,
    "vote_event_id": event.id,
  }
  client.post(URL, json=body, headers=headers_for(users["alice"]))
  response = client.get(
    f"{URL}/detect",
    params={"uuid": body["uuid"], "major": body["major"], "minor": body["minor"]},
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["detected"] is False


def test_detect_invalid_uuid(client, session, redis):
  users = make_users(session, redis, ["alice"])
  response = client.get(
    f"{URL}/detect",
    params={"uuid": "not-a-uuid", "major": 1, "minor": 2},
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["detected"] is False


def test_list_beacons(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  for minor in (1, 2, 3):
    client.post(
      URL,
      json={
        "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
        "major": 1,
        "minor": minor,
        "vote_event_id": event.id,
      },
      headers=headers_for(users["alice"]),
    )
  response = client.get(URL, headers=headers_for(users["alice"]))
  assert response.status_code == 200, response.text
  data = response.json()
  assert len(data) == 3


def test_get_beacon_by_id(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  create = client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
    },
    headers=headers_for(users["alice"]),
  )
  beacon_id = create.json()["id"]
  response = client.get(f"{URL}/{beacon_id}", headers=headers_for(users["alice"]))
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["id"] == beacon_id


def test_get_beacon_not_found(client, session, redis):
  users = make_users(session, redis, ["alice"])
  response = client.get(f"{URL}/999999", headers=headers_for(users["alice"]))
  assert response.status_code == 404, response.text


def test_put_update_beacon(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  event2 = make_event(session, users["alice"]["id"], "Party")
  create = client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
    },
    headers=headers_for(users["alice"]),
  )
  beacon_id = create.json()["id"]
  response = client.put(
    f"{URL}/{beacon_id}",
    json={
      "uuid": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "major": 5,
      "minor": 6,
      "vote_event_id": event2.id,
      "is_active": True,
    },
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["uuid"] == "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
  assert data["major"] == 5
  assert data["minor"] == 6
  assert data["vote_event_id"] == event2.id


def test_patch_update_preserves_unspecified(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  create = client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
      "is_active": True,
    },
    headers=headers_for(users["alice"]),
  )
  beacon_id = create.json()["id"]
  response = client.patch(
    f"{URL}/{beacon_id}",
    json={"is_active": False},
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 200, response.text
  data = response.json()
  assert data["is_active"] is False
  assert data["major"] == 1  # unchanged


def test_update_to_duplicate_identifier_conflict(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
    },
    headers=headers_for(users["alice"]),
  )
  create2 = client.post(
    URL,
    json={
      "uuid": "11111111-1111-1111-1111-111111111111",
      "major": 3,
      "minor": 4,
      "vote_event_id": event.id,
    },
    headers=headers_for(users["alice"]),
  )
  beacon2_id = create2.json()["id"]
  response = client.put(
    f"{URL}/{beacon2_id}",
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
      "is_active": True,
    },
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 409, response.text


def test_delete_beacon(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  create = client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
    },
    headers=headers_for(users["alice"]),
  )
  beacon_id = create.json()["id"]
  response = client.delete(f"{URL}/{beacon_id}", headers=headers_for(users["alice"]))
  assert response.status_code == 204, response.text
  # beacon gone
  get = client.get(f"{URL}/{beacon_id}", headers=headers_for(users["alice"]))
  assert get.status_code == 404


def test_delete_not_owner(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  create = client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
    },
    headers=headers_for(users["alice"]),
  )
  beacon_id = create.json()["id"]
  response = client.delete(f"{URL}/{beacon_id}", headers=headers_for(users["bob"]))
  assert response.status_code in (403, 404), response.text


def test_delete_does_not_delete_event(client, session, redis):
  users = make_users(session, redis, ["alice"])
  event = make_event(session, users["alice"]["id"], "Birthday")
  create = client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": event.id,
    },
    headers=headers_for(users["alice"]),
  )
  beacon_id = create.json()["id"]
  client.delete(f"{URL}/{beacon_id}", headers=headers_for(users["alice"]))
  # event still queryable via trackvote list
  response = client.get("/api/v1/trackvote", headers=headers_for(users["alice"]))
  assert response.status_code == 200, response.text
  events = response.json()
  assert any(e["id"] == event.id for e in events)


def test_unauthenticated_rejected(client):
  response = client.post(
    URL,
    json={
      "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
      "major": 1,
      "minor": 2,
      "vote_event_id": 1,
    },
  )
  assert response.status_code == 401, response.text


def test_event_creation_with_city(client, session, redis):
  users = make_users(session, redis, ["alice"])
  response = client.post(
    "/api/v1/trackvote",
    json={
      "title": "City Event",
      "city": "Casablanca",
    },
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 201, response.text
  data = response.json()
  assert data["city"] == "Casablanca"
  assert data["title"] == "City Event"


def test_event_creation_defaults_to_global_city(client, session, redis):
  users = make_users(session, redis, ["alice"])
  response = client.post(
    "/api/v1/trackvote",
    json={"title": "Global Event"},
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 201, response.text
  data = response.json()
  assert data["city"] == "Global"


def test_event_creation_with_beacon(client, session, redis):
  users = make_users(session, redis, ["alice"])
  response = client.post(
    "/api/v1/trackvote",
    json={
      "title": "Beacon Event",
      "city": "Rabat",
      "beacon": {
        "uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e",
        "major": 1,
        "minor": 2,
        "is_active": True,
      },
    },
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 201, response.text
  data = response.json()
  assert data["city"] == "Rabat"
  # Verify beacon was created and linked
  beacon_resp = client.get(
    f"{URL}/detect",
    params={"uuid": "f7826da6-4fa2-4e98-8024-bc5b71e0893e", "major": 1, "minor": 2},
    headers=headers_for(users["alice"]),
  )
  assert beacon_resp.status_code == 200
  beacon_data = beacon_resp.json()
  assert beacon_data["detected"] is True
  assert beacon_data["event"]["id"] == data["id"]


def test_event_creation_with_duplicate_beacon_conflict(client, session, redis):
  users = make_users(session, redis, ["alice"])
  # First event with beacon
  client.post(
    "/api/v1/trackvote",
    json={
      "title": "First Event",
      "beacon": {
        "uuid": "11111111-1111-1111-1111-111111111111",
        "major": 5,
        "minor": 6,
      },
    },
    headers=headers_for(users["alice"]),
  )
  # Second event with same beacon → conflict
  response = client.post(
    "/api/v1/trackvote",
    json={
      "title": "Second Event",
      "beacon": {
        "uuid": "11111111-1111-1111-1111-111111111111",
        "major": 5,
        "minor": 6,
      },
    },
    headers=headers_for(users["alice"]),
  )
  assert response.status_code == 409, response.text


def test_city_restricted_event_matching_city_enters(client, session, redis):
  users = make_users(session, redis, ["alice", "bob", "carol"])
  # Set bob's city to Casablanca
  bob = session.get(User, users["bob"]["id"])
  bob.city = City.CASABLANCA
  session.add(bob)
  session.commit()

  # Alice creates a Casablanca event
  create = client.post(
    "/api/v1/trackvote",
    json={"title": "Casablanca Event", "city": "Casablanca"},
    headers=headers_for(users["alice"]),
  )
  assert create.status_code == 201
  event_id = create.json()["id"]

  # Bob (Casablanca) can enter
  get_bob = client.get(
    f"/api/v1/trackvote/{event_id}", headers=headers_for(users["bob"])
  )
  assert get_bob.status_code == 200, get_bob.text

  # Alice (owner, Global) can enter - owner bypasses city check
  get_alice = client.get(
    f"/api/v1/trackvote/{event_id}", headers=headers_for(users["alice"])
  )
  assert get_alice.status_code == 200, get_alice.text

  # Carol (Global, not owner) cannot enter
  get_carol = client.get(
    f"/api/v1/trackvote/{event_id}", headers=headers_for(users["carol"])
  )
  assert get_carol.status_code == 404, get_carol.text


def test_city_restricted_event_non_matching_city_denied(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  bob = session.get(User, users["bob"]["id"])
  bob.city = City.RABAT
  session.add(bob)
  session.commit()

  create = client.post(
    "/api/v1/trackvote",
    json={"title": "Berlin Event", "city": "Berlin"},
    headers=headers_for(users["alice"]),
  )
  assert create.status_code == 201
  event_id = create.json()["id"]

  # Bob (Rabat) cannot enter Berlin event
  response = client.get(
    f"/api/v1/trackvote/{event_id}", headers=headers_for(users["bob"])
  )
  assert response.status_code == 404, response.text


def test_global_event_accessible_by_all(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  bob = session.get(User, users["bob"]["id"])
  bob.city = City.CASABLANCA
  session.add(bob)
  session.commit()

  create = client.post(
    "/api/v1/trackvote",
    json={"title": "Global Event", "city": "Global"},
    headers=headers_for(users["alice"]),
  )
  assert create.status_code == 201
  event_id = create.json()["id"]

  # Bob (Casablanca) can enter Global event
  response = client.get(
    f"/api/v1/trackvote/{event_id}", headers=headers_for(users["bob"])
  )
  assert response.status_code == 200, response.text


def test_owner_bypasses_city_check(client, session, redis):
  users = make_users(session, redis, ["alice"])
  # Alice is Global, creates a Casablanca event (she's the owner)
  create = client.post(
    "/api/v1/trackvote",
    json={"title": "Owner Event", "city": "Casablanca"},
    headers=headers_for(users["alice"]),
  )
  assert create.status_code == 201
  event_id = create.json()["id"]

  # Owner can enter their own event despite city mismatch
  response = client.get(
    f"/api/v1/trackvote/{event_id}", headers=headers_for(users["alice"])
  )
  assert response.status_code == 200, response.text


def test_list_events_filtered_by_city(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  bob = session.get(User, users["bob"]["id"])
  bob.city = City.CASABLANCA
  session.add(bob)
  session.commit()

  # Alice creates Casablanca event
  client.post(
    "/api/v1/trackvote",
    json={"title": "Casablanca Event", "city": "Casablanca"},
    headers=headers_for(users["alice"]),
  )
  # Bob creates Berlin event
  client.post(
    "/api/v1/trackvote",
    json={"title": "Berlin Event", "city": "Berlin"},
    headers=headers_for(users["bob"]),
  )
  # Both create Global events
  client.post(
    "/api/v1/trackvote",
    json={"title": "Global 1", "city": "Global"},
    headers=headers_for(users["alice"]),
  )
  client.post(
    "/api/v1/trackvote",
    json={"title": "Global 2", "city": "Global"},
    headers=headers_for(users["bob"]),
  )

  # Alice (Global) sees only Global events + her own Casablanca event
  alice_list = client.get("/api/v1/trackvote", headers=headers_for(users["alice"]))
  assert alice_list.status_code == 200
  alice_events = alice_list.json()
  alice_names = {e["title"] for e in alice_events}
  assert "Global 1" in alice_names
  assert "Global 2" in alice_names
  assert "Casablanca Event" in alice_names
  assert "Berlin Event" not in alice_names

  # Bob (Casablanca) sees Global events + his Berlin + Casablanca (Alice's)
  bob_list = client.get("/api/v1/trackvote", headers=headers_for(users["bob"]))
  assert bob_list.status_code == 200
  bob_events = bob_list.json()
  bob_names = {e["title"] for e in bob_events}
  assert "Global 1" in bob_names
  assert "Global 2" in bob_names
  assert "Berlin Event" in bob_names
  assert "Casablanca Event" in bob_names  # owner bypass


def test_delete_event_cascades_to_beacon(client, session, redis):
  users = make_users(session, redis, ["alice"])
  create = client.post(
    "/api/v1/trackvote",
    json={
      "title": "Event With Beacon",
      "beacon": {
        "uuid": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        "major": 9,
        "minor": 9,
        "is_active": True,
      },
    },
    headers=headers_for(users["alice"]),
  )
  assert create.status_code == 201, create.text
  event_id = create.json()["id"]

  # Beacon is detectable before delete
  detect_before = client.get(
    f"{URL}/detect",
    params={
      "uuid": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "major": 9,
      "minor": 9,
    },
    headers=headers_for(users["alice"]),
  )
  assert detect_before.json()["detected"] is True

  # Delete the event → beacon should be cascade-deleted by DB FK
  delete = client.delete(
    f"/api/v1/trackvote/{event_id}", headers=headers_for(users["alice"])
  )
  assert delete.status_code == 204, delete.text

  # Beacon no longer detectable
  detect_after = client.get(
    f"{URL}/detect",
    params={
      "uuid": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "major": 9,
      "minor": 9,
    },
    headers=headers_for(users["alice"]),
  )
  assert detect_after.json()["detected"] is False


UUID = "f7826da6-4fa2-4e98-8024-bc5b71e0893e"


def add_beacon(client, user, event_id, uuid=UUID, minor=2):
  return client.post(
    URL,
    json={"uuid": uuid, "major": 1, "minor": minor, "vote_event_id": event_id},
    headers=headers_for(user),
  )


def detect(client, user, uuid=UUID):
  return client.get(
    f"{URL}/detect",
    params={"uuid": uuid, "major": 1, "minor": 2},
    headers=headers_for(user),
  ).json()


def test_detect_returns_event_details(client, session, redis):
  alice = make_users(session, redis, ["alice"])["alice"]
  details = {
    "title": "Friday",
    "description": "Weekly session",
    "starts_at": "2020-01-01T19:00:00Z",
    "ends_at": "2020-01-01T22:00:00Z",
  }
  body = {**details, "beacon": {"uuid": UUID, "major": 1, "minor": 2}}
  created = client.post("/api/v1/trackvote", json=body, headers=headers_for(alice))
  assert created.status_code == 201, created.text
  # Ended long ago, still detected: the app decides what to show.
  found = detect(client, alice)
  assert found["detected"] is True
  assert {key: found["event"][key] for key in details} == details


def test_uuid_spelling_does_not_matter(client, session, redis):
  alice = make_users(session, redis, ["alice"])["alice"]
  event = make_event(session, alice["id"])
  created = add_beacon(client, alice, event.id, UUID.upper())
  assert created.json()["uuid"] == UUID
  assert add_beacon(client, alice, event.id, UUID).status_code == 409
  patched = client.patch(
    f"{URL}/{created.json()['id']}",
    json={"uuid": UUID.upper()},
    headers=headers_for(alice),
  )
  assert patched.json()["uuid"] == UUID
  assert detect(client, alice, UUID.upper())["detected"] is True


def test_invalid_uuid_is_refused(client, session, redis):
  alice = make_users(session, redis, ["alice"])["alice"]
  event = make_event(session, alice["id"])
  assert add_beacon(client, alice, event.id, "not-a-uuid").status_code == 422
  nested = client.post(
    "/api/v1/trackvote",
    json={"title": "X", "beacon": {"uuid": "nope", "major": 1, "minor": 2}},
    headers=headers_for(alice),
  )
  assert nested.status_code == 422


def test_detect_hides_events_the_user_cannot_see(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  event = make_event(session, users["alice"]["id"])
  add_beacon(client, users["alice"], event.id)
  assert detect(client, users["bob"])["detected"] is True

  for restriction in (
    {"visibility": "private"},
    {"visibility": "public", "city": "Berlin"},
  ):
    orm_event = session.get(VoteEvent, event.id)
    orm_event.sqlmodel_update(EventCreate(title="E", **restriction).model_dump())
    session.add(orm_event)
    session.commit()
    hidden = detect(client, users["bob"])
    assert hidden == {"detected": False, "beacon": None, "event": None}
    assert detect(client, users["alice"])["detected"] is True


def test_list_shows_only_own_beacons_with_event(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  mine = make_event(session, users["alice"]["id"], "Mine")
  other = make_event(session, users["bob"]["id"], "Other")
  add_beacon(client, users["alice"], mine.id, minor=1)
  add_beacon(client, users["bob"], other.id, minor=2)
  beacons = client.get(URL, headers=headers_for(users["alice"])).json()
  assert [b["event"]["title"] for b in beacons] == ["Mine"]


def test_cannot_move_beacon_to_event_of_another_user(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  mine = make_event(session, users["alice"]["id"])
  other = make_event(session, users["bob"]["id"])
  beacon = add_beacon(client, users["alice"], mine.id).json()
  url = f"{URL}/{beacon['id']}"
  headers = headers_for(users["alice"])
  for event_id, expected in ((other.id, 403), (99999, 404)):
    full = {
      "uuid": UUID,
      "major": 1,
      "minor": 2,
      "is_active": True,
      "vote_event_id": event_id,
    }
    assert client.put(url, json=full, headers=headers).status_code == expected
    moved = client.patch(url, json={"vote_event_id": event_id}, headers=headers)
    assert moved.status_code == expected
  assert client.get(url, headers=headers).json()["vote_event_id"] == mine.id


def test_matching_city_user_can_vote(client, session, redis):
  users = make_users(session, redis, ["alice", "bob"])
  bob = headers_for(users["bob"])
  created = client.post(
    "/api/v1/trackvote",
    json={"title": "Berlin", "city": "Berlin"},
    headers=headers_for(users["alice"]),
  )
  url = f"/api/v1/trackvote/{created.json()['id']}"
  assert client.get(url, headers=bob).status_code == 404
  client.patch("/api/v1/users/me", json={"city": "Berlin"}, headers=bob)
  assert client.get(url, headers=bob).json()["can_vote"] is True
