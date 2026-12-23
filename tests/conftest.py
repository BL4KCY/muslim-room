import os
from collections.abc import Iterator

os.environ["AUTH_COOKIE_SECURE"] = "false"  # TestClient serves http://testserver.

import pytest
from fastapi.testclient import TestClient
from redis_fastapi import get_async_redis
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.app import app
from app.db.database import get_session


class FakeRedis:
  def __init__(self) -> None:
    self.data: dict[str, str | bytes | int] = {}
    self.expiries: dict[str, int] = {}

  async def set(self, key: str, value: str, ex: int | None = None) -> None:
    self.data[key] = value

  async def get(self, key: str) -> str | bytes | None:
    return self.data.get(key)

  async def delete(self, key: str) -> None:
    self.data.pop(key, None)

  async def getdel(self, key: str) -> str | bytes | int | None:
    value = self.data.pop(key, None)
    self.expiries.pop(key, None)
    return value

  async def incr(self, key: str) -> int:
    value = int(self.data.get(key, 0)) + 1
    self.data[key] = value
    return value

  async def expire(self, key: str, seconds: int, nx: bool = False) -> None:
    if key in self.data and not (nx and key in self.expiries):
      self.expiries[key] = seconds

  async def sadd(self, key: str, *members: str) -> int:
    current = self.data.get(key)
    values = set(current.split(",")) if isinstance(current, str) and current else set()
    values.update(members)
    self.data[key] = ",".join(sorted(values))
    return len(values)

  async def srem(self, key: str, *members: str) -> int:
    current = self.data.get(key)
    if not isinstance(current, str):
      return 0
    values = set(current.split(",")) if current else set()
    for member in members:
      values.discard(member)
    if values:
      self.data[key] = ",".join(sorted(values))
    else:
      self.data.pop(key, None)
    return len(values)

  async def smembers(self, key: str) -> set[str | bytes]:
    current = self.data.get(key)
    if isinstance(current, bytes):
      current = current.decode()
    if not isinstance(current, str) or not current:
      return set()
    return set(current.split(","))


@pytest.fixture
def engine() -> Iterator:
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
def session(engine) -> Iterator[Session]:
  with Session(engine) as session:
    yield session


@pytest.fixture
def no_email(monkeypatch):
  async def fake_send(*args, **kwargs):
    return None

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fake_send)


@pytest.fixture
def redis() -> FakeRedis:
  return FakeRedis()


@pytest.fixture
def client(session: Session, redis: FakeRedis) -> Iterator[TestClient]:
  def override_get_session() -> Iterator[Session]:
    yield session

  app.dependency_overrides[get_session] = override_get_session
  app.dependency_overrides[get_async_redis] = lambda: redis
  with TestClient(app) as test_client:
    yield test_client
  app.dependency_overrides.clear()
