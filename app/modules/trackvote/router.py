from pathlib import Path

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import HTMLResponse

from app.core.config import get_settings
from app.dependences import SessionDep
from app.modules.playlists.router import Publisher, UserId, run_db
from app.modules.trackvote import service
from app.modules.trackvote.events import announce
from app.modules.trackvote.schema import (
  EventCreate,
  EventDetail,
  EventSummary,
  EventUpdate,
  InviteIn,
  InviteOut,
  SuggestionCreate,
)

router = APIRouter(prefix="/trackvote", tags=["trackvote"])


@router.post("", response_model=EventDetail, status_code=status.HTTP_201_CREATED)
async def create_event(body: EventCreate, user_id: UserId, session: SessionDep):
  return await run_db(session, service.create_event, user_id, body)


@router.get("", response_model=list[EventSummary])
async def list_events(user_id: UserId, session: SessionDep):
  return await run_db(session, service.list_events, user_id)


@router.get("/{event_id}", response_model=EventDetail)
async def get_event(event_id: int, user_id: UserId, session: SessionDep):
  return await run_db(session, service.get_event, user_id, event_id)


@router.patch("/{event_id}", response_model=EventDetail)
async def update_event(
  event_id: int,
  body: EventUpdate,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(session, service.update_event, user_id, event_id, body)
  await announce(publisher, events)
  return detail


@router.put("/{event_id}/join", response_model=EventDetail)
async def join_event(
  event_id: int, user_id: UserId, session: SessionDep, publisher: Publisher
):
  detail, events = await run_db(session, service.join_event, user_id, event_id)
  await announce(publisher, events)
  return detail


@router.delete("/{event_id}/join", status_code=status.HTTP_204_NO_CONTENT)
async def leave_event(
  event_id: int, user_id: UserId, session: SessionDep, publisher: Publisher
):
  events = await run_db(session, service.leave_event, user_id, event_id)
  await announce(publisher, events)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_event(
  event_id: int, user_id: UserId, session: SessionDep, publisher: Publisher
):
  events = await run_db(session, service.delete_event, user_id, event_id)
  await announce(publisher, events)


@router.get("/{event_id}/invites", response_model=list[InviteOut])
async def list_invites(event_id: int, user_id: UserId, session: SessionDep):
  return await run_db(session, service.list_invites, user_id, event_id)


@router.put("/{event_id}/invites", response_model=InviteOut)
async def set_invite(
  event_id: int,
  body: InviteIn,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  invite, events = await run_db(session, service.set_invite, user_id, event_id, body)
  await announce(publisher, events)
  return invite


@router.delete("/{event_id}/invites/{guest_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_invite(
  event_id: int,
  guest_id: int,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  events = await run_db(session, service.remove_invite, user_id, event_id, guest_id)
  await announce(publisher, events)


@router.post("/{event_id}/suggestions", response_model=EventDetail)
async def suggest_track(
  event_id: int,
  body: SuggestionCreate,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(session, service.suggest_track, user_id, event_id, body)
  await announce(publisher, events)
  return detail


@router.delete("/{event_id}/suggestions/{suggestion_id}", response_model=EventDetail)
async def remove_suggestion(
  event_id: int,
  suggestion_id: int,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(
    session, service.remove_suggestion, user_id, event_id, suggestion_id
  )
  await announce(publisher, events)
  return detail


@router.put("/{event_id}/suggestions/{suggestion_id}/vote", response_model=EventDetail)
async def vote(
  event_id: int,
  suggestion_id: int,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(session, service.vote, user_id, event_id, suggestion_id)
  await announce(publisher, events)
  return detail


@router.delete(
  "/{event_id}/suggestions/{suggestion_id}/vote", response_model=EventDetail
)
async def unvote(
  event_id: int,
  suggestion_id: int,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(
    session, service.unvote, user_id, event_id, suggestion_id
  )
  await announce(publisher, events)
  return detail


@router.post("/{event_id}/advance", response_model=EventDetail)
async def advance(
  event_id: int, user_id: UserId, session: SessionDep, publisher: Publisher
):
  detail, events = await run_db(session, service.advance, user_id, event_id)
  await announce(publisher, events)
  return detail


page_router = APIRouter(tags=["trackvote"])
TEST_PAGE = Path(__file__).with_name("test_page.html")


@page_router.get("/trackvote-test", include_in_schema=False)
async def test_page():
  if not get_settings().debug:
    raise HTTPException(status.HTTP_404_NOT_FOUND)
  return HTMLResponse(TEST_PAGE.read_text(encoding="utf-8"))
