import asyncio
import json
import threading

import pytest
from fastapi import HTTPException
from sqlmodel import Session, SQLModel, create_engine

from app.app import app
from app.core.security import create_access_token
from app.core.session_store import create_session
from app.modules.playlists.events import get_publisher
from app.modules.trackvote import service
from app.modules.trackvote.access import DbAccessChecker
from app.modules.trackvote.schema import EventCreate, SuggestionCreate
from app.modules.users.model import User
from app.modules.users.types import JoinMethod


class FakePublisher:
  def __init__(self) -> None:
    self.sent: list[dict] = []

  async def publish(self, channel: str, message: str) -> None:
    self.sent.append(json.loads(message))


@pytest.fixture
def publisher(client):
  fake = FakePublisher()
  app.dependency_overrides[get_publisher] = lambda: fake
  return fake


def make_users(session, redis, names=("alice", "bob", "carol")) -> dict[str, dict]:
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
    sid, _ = asyncio.run(create_session(redis, user.id))
    token = create_access_token(
      {"sub": name, "uid": user.id, "scopes": ["me"], "sid": sid}
    )
    result[name] = {"id": user.id, "headers": {"Authorization": f"Bearer {token}"}}
  return result


@pytest.fixture
def users(session, redis) -> dict[str, dict]:
  return make_users(session, redis)


URL = "/api/v1/trackvote"


def make(client, users, **fields) -> int:
  response = client.post(
    URL, json={"title": "Friday", **fields}, headers=users["alice"]["headers"]
  )
  assert response.status_code == 201, response.text
  return response.json()["id"]


def suggest(client, users, event_id, who="alice", surah=1):
  return client.post(
    f"{URL}/{event_id}/suggestions",
    json={"reciter_id": 1, "moshaf_id": 1, "surah_number": surah},
    headers=users[who]["headers"],
  )


def suggestion_id(response, surah) -> int:
  found = [s for s in response.json()["suggestions"] if s["surah_number"] == surah]
  return found[0]["id"]


def vote(client, users, event_id, sid, who="alice"):
  return client.put(
    f"{URL}/{event_id}/suggestions/{sid}/vote", headers=users[who]["headers"]
  )


def invite(client, users, event_id, name):
  return client.put(
    f"{URL}/{event_id}/invites",
    json={"username": name},
    headers=users["alice"]["headers"],
  )


def test_defaults_are_public_and_everyone_votes(client, users, publisher):
  event_id = make(client, users)
  detail = client.get(f"{URL}/{event_id}", headers=users["bob"]["headers"]).json()
  assert detail["visibility"] == "public"
  assert detail["vote_license"] == "everyone"
  assert detail["can_vote"] is True
  assert detail["suggestions"] == []
  assert detail["next_track"] is None


def test_requires_login(client, publisher):
  assert client.get(URL).status_code == 401


def test_most_voted_leads_and_ties_go_to_the_oldest(client, users, publisher):
  event_id = make(client, users)
  suggest(client, users, event_id, "alice", surah=1)
  suggest(client, users, event_id, "bob", surah=2)
  response = suggest(client, users, event_id, "carol", surah=3)
  first, second, third = (suggestion_id(response, n) for n in (1, 2, 3))

  # No votes: the oldest suggestion leads.
  assert response.json()["next_track"]["surah_number"] == 1

  vote(client, users, event_id, third, "alice")
  response = vote(client, users, event_id, third, "bob")
  assert response.json()["next_track"]["surah_number"] == 3
  assert [s["votes"] for s in response.json()["suggestions"]] == [2, 0, 0]

  # A tie on votes goes to the oldest suggestion.
  vote(client, users, event_id, first, "carol")
  response = vote(client, users, event_id, first, "bob")
  assert [s["surah_number"] for s in response.json()["suggestions"]] == [1, 3, 2]
  assert response.json()["next_track"]["surah_number"] == 1
  assert second not in [s["id"] for s in response.json()["suggestions"][:2]]


def test_one_vote_per_user_and_voting_again_moves_it(client, users, publisher):
  event_id = make(client, users)
  suggest(client, users, event_id, surah=1)
  response = suggest(client, users, event_id, surah=2)
  first, second = suggestion_id(response, 1), suggestion_id(response, 2)

  vote(client, users, event_id, first, "bob")
  response = vote(client, users, event_id, second, "bob")
  by_surah = {s["surah_number"]: s for s in response.json()["suggestions"]}
  assert by_surah[1]["votes"] == 0
  assert by_surah[2]["votes"] == 1
  assert by_surah[2]["voted"] is True and by_surah[1]["voted"] is False

  # Same vote again: nothing changes, nothing is published.
  publisher.sent.clear()
  vote(client, users, event_id, second, "bob")
  assert publisher.sent == []

  url = f"{URL}/{event_id}/suggestions/{second}/vote"
  response = client.delete(url, headers=users["bob"]["headers"])
  assert [s["votes"] for s in response.json()["suggestions"]] == [0, 0]


def test_duplicate_suggestion_is_refused(client, users, publisher):
  event_id = make(client, users)
  assert suggest(client, users, event_id, "alice", surah=5).status_code == 200
  assert suggest(client, users, event_id, "bob", surah=5).status_code == 409


def test_suggestion_validation(client, users, publisher):
  event_id = make(client, users)
  response = client.post(
    f"{URL}/{event_id}/suggestions",
    json={"reciter_id": 1, "moshaf_id": 1, "surah_number": 115},
    headers=users["alice"]["headers"],
  )
  assert response.status_code == 422


def test_cannot_vote_for_a_suggestion_of_another_event(client, users, publisher):
  one, two = make(client, users), make(client, users)
  response = suggest(client, users, one, surah=1)
  sid = suggestion_id(response, 1)
  assert vote(client, users, two, sid, "bob").status_code == 404


def test_private_event_is_invisible_to_outsiders(client, users, publisher):
  event_id = make(client, users, visibility="private")
  bob, carol = users["bob"]["headers"], users["carol"]["headers"]
  assert client.get(f"{URL}/{event_id}", headers=bob).status_code == 404
  assert client.put(f"{URL}/{event_id}/join", headers=bob).status_code == 404
  assert suggest(client, users, event_id, "bob").status_code == 404
  assert client.get(URL, headers=bob).json() == []

  invite(client, users, event_id, "bob")
  assert client.get(f"{URL}/{event_id}", headers=bob).status_code == 200
  assert suggest(client, users, event_id, "bob").status_code == 200
  assert client.get(f"{URL}/{event_id}", headers=carol).status_code == 404


def test_invited_license_blocks_non_members(client, users, publisher):
  event_id = make(client, users, vote_license="invited")
  response = suggest(client, users, event_id, "alice", surah=1)
  sid = suggestion_id(response, 1)
  bob = users["bob"]["headers"]

  detail = client.get(f"{URL}/{event_id}", headers=bob).json()
  assert detail["can_vote"] is False
  assert suggest(client, users, event_id, "bob", surah=2).status_code == 403
  assert vote(client, users, event_id, sid, "bob").status_code == 403

  # Joining (public event) makes bob a member who may vote.
  client.put(f"{URL}/{event_id}/join", headers=bob)
  assert vote(client, users, event_id, sid, "bob").status_code == 200


def test_leaving_a_restricted_event_drops_your_vote(client, users, publisher):
  event_id = make(client, users, vote_license="invited")
  response = suggest(client, users, event_id, "alice", surah=1)
  sid = suggestion_id(response, 1)
  bob = users["bob"]["headers"]
  client.put(f"{URL}/{event_id}/join", headers=bob)
  vote(client, users, event_id, sid, "bob")

  assert client.delete(f"{URL}/{event_id}/join", headers=bob).status_code == 204
  detail = client.get(f"{URL}/{event_id}", headers=users["alice"]["headers"]).json()
  assert detail["suggestions"][0]["votes"] == 0


def test_tightening_the_license_drops_outsider_votes(client, users, publisher):
  event_id = make(client, users)
  response = suggest(client, users, event_id, "alice", surah=1)
  sid = suggestion_id(response, 1)
  vote(client, users, event_id, sid, "bob")
  vote(client, users, event_id, sid, "alice")

  response = client.patch(
    f"{URL}/{event_id}",
    json={"vote_license": "invited"},
    headers=users["alice"]["headers"],
  )
  assert response.json()["suggestions"][0]["votes"] == 1  # only the owner's


def test_only_owner_can_change_settings_advance_and_delete(client, users, publisher):
  event_id = make(client, users)
  bob = users["bob"]["headers"]
  assert client.patch(f"{URL}/{event_id}", json={}, headers=bob).status_code == 403
  assert client.post(f"{URL}/{event_id}/advance", headers=bob).status_code == 403
  assert client.delete(f"{URL}/{event_id}", headers=bob).status_code == 403


def test_remove_suggestion_rules(client, users, publisher):
  event_id = make(client, users)
  response = suggest(client, users, event_id, "bob", surah=1)
  sid = suggestion_id(response, 1)
  vote(client, users, event_id, sid, "carol")
  url = f"{URL}/{event_id}/suggestions/{sid}"

  assert client.delete(url, headers=users["carol"]["headers"]).status_code == 403
  response = client.delete(url, headers=users["bob"]["headers"])
  assert response.status_code == 200
  assert response.json()["suggestions"] == []
  # The vote went with it: carol can vote again for something else.
  response = suggest(client, users, event_id, "carol", surah=2)
  assert (
    vote(client, users, event_id, suggestion_id(response, 2), "carol").status_code
    == 200
  )


def test_advance_plays_the_winner(client, users, publisher):
  event_id = make(client, users)
  suggest(client, users, event_id, surah=1)
  suggest(client, users, event_id, surah=2)
  response = suggest(client, users, event_id, surah=3)
  one, two, three = (suggestion_id(response, n) for n in (1, 2, 3))
  vote(client, users, event_id, two, "alice")
  vote(client, users, event_id, two, "bob")
  vote(client, users, event_id, three, "carol")

  publisher.sent.clear()
  response = client.post(f"{URL}/{event_id}/advance", headers=users["alice"]["headers"])
  assert response.status_code == 200
  detail = response.json()
  assert detail["now_playing"] == {"reciter_id": 1, "moshaf_id": 1, "surah_number": 2}
  assert [s["surah_number"] for s in detail["suggestions"]] == [3, 1]
  assert [e["data"]["action"] for e in publisher.sent] == ["advanced"]
  # Bob's vote was on the winner: he is free to vote again.
  assert vote(client, users, event_id, one, "bob").status_code == 200


def test_advance_with_nothing_suggested(client, users, publisher):
  event_id = make(client, users)
  response = client.post(f"{URL}/{event_id}/advance", headers=users["alice"]["headers"])
  assert response.status_code == 409


def test_list_shows_next_track_and_members(client, users, publisher):
  event_id = make(client, users)
  response = suggest(client, users, event_id, surah=7)
  vote(client, users, event_id, suggestion_id(response, 7), "bob")
  client.put(f"{URL}/{event_id}/join", headers=users["bob"]["headers"])

  listed = client.get(URL, headers=users["bob"]["headers"]).json()[0]
  assert listed["member_count"] == 2
  assert listed["is_member"] is True
  assert listed["next_track"]["surah_number"] == 7
  assert listed["next_track"]["votes"] == 1
  assert listed["next_track"]["voted"] is True


def test_events_are_published_after_changes(client, users, publisher):
  event_id = make(client, users)
  response = suggest(client, users, event_id, surah=1)
  vote(client, users, event_id, suggestion_id(response, 1), "bob")
  assert [e["data"]["action"] for e in publisher.sent] == ["track_suggested", "voted"]
  assert {e["room"] for e in publisher.sent} == {f"trackvote:{event_id}"}
  versions = [e["version"] for e in publisher.sent]
  assert versions == [1, 2]


def test_private_leave_and_delete_publish_access_events(client, users, publisher):
  event_id = make(client, users, visibility="private")
  invite(client, users, event_id, "bob")
  publisher.sent.clear()
  client.delete(f"{URL}/{event_id}/join", headers=users["bob"]["headers"])
  assert [e["type"] for e in publisher.sent] == [
    "access.revoked",
    "trackvote.updated",
  ]
  publisher.sent.clear()
  client.delete(f"{URL}/{event_id}", headers=users["alice"]["headers"])
  assert [e["type"] for e in publisher.sent] == ["trackvote.updated", "access.changed"]


def test_delete_removes_everything(client, users, publisher):
  event_id = make(client, users)
  response = suggest(client, users, event_id, surah=1)
  vote(client, users, event_id, suggestion_id(response, 1), "bob")
  response = client.delete(f"{URL}/{event_id}", headers=users["alice"]["headers"])
  assert response.status_code == 204
  assert (
    client.get(f"{URL}/{event_id}", headers=users["bob"]["headers"]).status_code == 404
  )


def test_db_access_checker(client, users, publisher, engine):
  public = make(client, users)
  private = make(client, users, visibility="private")
  invite(client, users, private, "bob")
  checker = DbAccessChecker(lambda: Session(engine))

  def can(name, room):
    return asyncio.run(checker.can_view(users[name]["id"], room))

  assert can("carol", f"trackvote:{public}")
  assert can("alice", f"trackvote:{private}")
  assert can("bob", f"trackvote:{private}")
  assert not can("carol", f"trackvote:{private}")
  for room in ("trackvote:999", f"trackvote:0{public}", f"playlist:{public}", "x"):
    assert not can("alice", room)


def test_routing_checker_sends_rooms_to_the_right_checker():
  from app.modules.realtime.access import RoutingAccessChecker

  class Always:
    def __init__(self, answer):
      self.answer = answer

    async def can_view(self, user_id, room):
      return self.answer

  checker = RoutingAccessChecker({"a": Always(True), "b": Always(False)})
  assert asyncio.run(checker.can_view(1, "a:1"))
  assert not asyncio.run(checker.can_view(1, "b:1"))
  assert not asyncio.run(checker.can_view(1, "c:1"))


def test_concurrent_votes_keep_one_vote_per_user(tmp_path, redis):
  """Many users and repeated votes at once: counts must stay exact."""
  engine = create_engine(
    f"sqlite:///{tmp_path / 'race.db'}", connect_args={"timeout": 60}
  )
  SQLModel.metadata.create_all(engine)
  with Session(engine) as session:
    people = make_users(session, redis, [f"user{i}" for i in range(8)])
    ids = [person["id"] for person in people.values()]
    owner = ids[0]
    event = service.create_event(session, owner, EventCreate(title="Race"))
    for surah in (1, 2):
      detail, _ = service.suggest_track(
        session,
        owner,
        event.id,
        SuggestionCreate(reciter_id=1, moshaf_id=1, surah_number=surah),
      )
    sids = [s.id for s in detail.suggestions]

  failures: list[Exception] = []

  def work(user_id: int, rounds: int) -> None:
    for round_number in range(rounds):
      try:
        with Session(engine) as session:
          service.vote(session, user_id, event.id, sids[round_number % 2])
      except HTTPException as error:
        if error.status_code != 409:
          failures.append(error)
      except Exception as error:  # pragma: no cover - the test must show it
        failures.append(error)

  threads = [threading.Thread(target=work, args=(uid, 6)) for uid in ids]
  for thread in threads:
    thread.start()
  for thread in threads:
    thread.join()
  assert failures == []

  with Session(engine) as session:
    detail = service.get_event(session, owner, event.id)
  # Every user voted six times but holds exactly one vote at the end.
  assert sum(s.votes for s in detail.suggestions) == len(ids)
  engine.dispose()


DETAILS = {
  "description": "Weekly session",
  "starts_at": "2026-12-21T19:00:00Z",
  "ends_at": "2026-12-21T22:00:00Z",
  "is_active": False,
}


def test_event_details_round_trip(client, users, publisher):
  alice = users["alice"]["headers"]
  body = {"title": "Friday", **DETAILS, "starts_at": "2026-12-21T20:00:00+01:00"}
  created = client.post(URL, json=body, headers=alice)
  assert created.status_code == 201, created.text
  event_id = created.json()["id"]
  fetched = client.get(f"{URL}/{event_id}", headers=alice).json()
  listed = client.get(URL, headers=alice).json()[0]
  for answer in (created.json(), fetched, listed):
    assert {key: answer[key] for key in DETAILS} == DETAILS


def test_event_details_can_be_changed_and_cleared(client, users, publisher):
  alice = users["alice"]["headers"]
  event_id = make(client, users)
  url = f"{URL}/{event_id}"
  changed = client.patch(url, json=DETAILS, headers=alice).json()
  assert {key: changed[key] for key in DETAILS} == DETAILS

  # Fields that are not sent stay as they are.
  renamed = client.patch(url, json={"title": "Sunday"}, headers=alice).json()
  assert {key: renamed[key] for key in DETAILS} == DETAILS

  cleared = client.patch(url, json=dict.fromkeys(DETAILS), headers=alice).json()
  assert cleared["description"] is None
  assert cleared["starts_at"] is None
  assert cleared["ends_at"] is None
  assert cleared["is_active"] is False  # not clearable: null is ignored


@pytest.mark.parametrize(
  "dates",
  [
    {"starts_at": "2026-12-21T22:00:00Z", "ends_at": "2026-12-21T19:00:00Z"},
    {"starts_at": "2026-12-21T19:00:00Z", "ends_at": "2026-12-21T19:00:00Z"},
    {"starts_at": "2026-12-21T19:00:00"},
    {"starts_at": "0001-01-01T00:00:00+05:00"},
  ],
)
def test_bad_dates_are_refused(client, users, publisher, dates):
  alice = users["alice"]["headers"]
  body = {"title": "Friday", **dates}
  assert client.post(URL, json=body, headers=alice).status_code == 422
  event_id = make(client, users)
  response = client.patch(f"{URL}/{event_id}", json=dates, headers=alice)
  assert response.status_code == 422


def test_partial_date_change_is_checked_against_stored_dates(client, users, publisher):
  alice = users["alice"]["headers"]
  url = f"{URL}/{make(client, users, **DETAILS)}"
  for bad in (
    {"starts_at": "2026-12-21T23:00:00Z"},
    {"ends_at": "2026-12-21T18:00:00Z"},
  ):
    assert client.patch(url, json=bad, headers=alice).status_code == 422
  unchanged = client.get(url, headers=alice).json()
  assert {key: unchanged[key] for key in DETAILS} == DETAILS
