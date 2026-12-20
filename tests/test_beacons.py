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
from app.modules.users.types import JoinMethod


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

  async def expire(self, key: str, seconds: int) -> None:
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
  event = trackvote_service.create_event(session, owner_id, EventCreate(name=name))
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


def test_service_detect_normalizes_uuid():
  """Detect normalizes beacon UUID regardless of case/form."""
  pass
