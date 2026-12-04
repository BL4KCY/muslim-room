from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.app import app
from app.db.database import get_session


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
def client(session: Session) -> Iterator[TestClient]:
  def override_get_session() -> Iterator[Session]:
    yield session

  app.dependency_overrides[get_session] = override_get_session
  with TestClient(app) as test_client:
    yield test_client
  app.dependency_overrides.clear()
