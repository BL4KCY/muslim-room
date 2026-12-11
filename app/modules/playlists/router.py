from collections.abc import Callable
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import HTMLResponse
from redis.asyncio import Redis
from sqlmodel import Session

from app.core.config import get_settings
from app.dependences import SessionDep
from app.modules.playlists import service
from app.modules.playlists.events import announce, get_publisher
from app.modules.playlists.quran import QuranDep, Reciter, ReciterDetail
from app.modules.playlists.schema import (
  InviteIn,
  InviteOut,
  PlaylistCreate,
  PlaylistDetail,
  PlaylistSummary,
  PlaylistUpdate,
  TrackCreate,
  TrackMove,
)
from app.modules.users.model import User
from app.modules.users.router import get_current_active_user


async def current_user_id(
  user: Annotated[User, Depends(get_current_active_user)], session: SessionDep
) -> int:
  user_id = user.id
  # Give the database connection back before we wait for anything else.
  session.close()
  return user_id


UserId = Annotated[int, Depends(current_user_id)]
Publisher = Annotated[Redis, Depends(get_publisher)]


async def run_db[T](session: Session, work: Callable[..., T], *args) -> T:
  """Run database work in a thread, so a lock wait never blocks the server."""

  def call() -> T:
    try:
      return work(session, *args)
    finally:
      session.close()  # rolls back (and unlocks) if the work failed

  return await run_in_threadpool(call)


router = APIRouter(prefix="/playlists", tags=["playlists"])


@router.post("", response_model=PlaylistDetail, status_code=status.HTTP_201_CREATED)
async def create_playlist(body: PlaylistCreate, user_id: UserId, session: SessionDep):
  return await run_db(session, service.create_playlist, user_id, body)


@router.get("", response_model=list[PlaylistSummary])
async def list_playlists(user_id: UserId, session: SessionDep):
  return await run_db(session, service.list_playlists, user_id)


@router.get("/{playlist_id}", response_model=PlaylistDetail)
async def get_playlist(playlist_id: int, user_id: UserId, session: SessionDep):
  return await run_db(session, service.get_playlist, user_id, playlist_id)


@router.patch("/{playlist_id}", response_model=PlaylistDetail)
async def update_playlist(
  playlist_id: int,
  body: PlaylistUpdate,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(
    session, service.update_playlist, user_id, playlist_id, body
  )
  await announce(publisher, events)
  return detail


@router.put("/{playlist_id}/join", response_model=PlaylistDetail)
async def join_playlist(
  playlist_id: int, user_id: UserId, session: SessionDep, publisher: Publisher
):
  detail, events = await run_db(session, service.join_playlist, user_id, playlist_id)
  await announce(publisher, events)
  return detail


@router.delete("/{playlist_id}/join", status_code=status.HTTP_204_NO_CONTENT)
async def leave_playlist(
  playlist_id: int, user_id: UserId, session: SessionDep, publisher: Publisher
):
  events = await run_db(session, service.leave_playlist, user_id, playlist_id)
  await announce(publisher, events)


@router.delete("/{playlist_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_playlist(
  playlist_id: int, user_id: UserId, session: SessionDep, publisher: Publisher
):
  events = await run_db(session, service.delete_playlist, user_id, playlist_id)
  await announce(publisher, events)


@router.get("/{playlist_id}/invites", response_model=list[InviteOut])
async def list_invites(playlist_id: int, user_id: UserId, session: SessionDep):
  return await run_db(session, service.list_invites, user_id, playlist_id)


@router.put("/{playlist_id}/invites", response_model=InviteOut)
async def set_invite(
  playlist_id: int,
  body: InviteIn,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  invite, events = await run_db(session, service.set_invite, user_id, playlist_id, body)
  await announce(publisher, events)
  return invite


@router.delete(
  "/{playlist_id}/invites/{guest_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def remove_invite(
  playlist_id: int,
  guest_id: int,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  events = await run_db(session, service.remove_invite, user_id, playlist_id, guest_id)
  await announce(publisher, events)


@router.post("/{playlist_id}/tracks", response_model=PlaylistDetail)
async def add_track(
  playlist_id: int,
  body: TrackCreate,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
  catalog: QuranDep,
):
  # Ask the external service before locking: never hold a lock during network calls.
  source = await catalog.resolve(body.reciter_id, body.moshaf_id, body.surah_number)
  detail, events = await run_db(
    session, service.add_track, user_id, playlist_id, body, source
  )
  await announce(publisher, events)
  return detail


@router.delete("/{playlist_id}/tracks/{track_id}", response_model=PlaylistDetail)
async def remove_track(
  playlist_id: int,
  track_id: int,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(
    session, service.remove_track, user_id, playlist_id, track_id
  )
  await announce(publisher, events)
  return detail


@router.post("/{playlist_id}/tracks/{track_id}/move", response_model=PlaylistDetail)
async def move_track(
  playlist_id: int,
  track_id: int,
  body: TrackMove,
  user_id: UserId,
  session: SessionDep,
  publisher: Publisher,
):
  detail, events = await run_db(
    session,
    service.move_track,
    user_id,
    playlist_id,
    track_id,
    body.after_track_id,
  )
  await announce(publisher, events)
  return detail


quran_router = APIRouter(prefix="/quran", tags=["quran"])


@quran_router.get("/reciters", response_model=list[Reciter])
async def search_reciters(_user: UserId, catalog: QuranDep, search: str = ""):
  return await catalog.search_reciters(search)


@quran_router.get("/reciters/{reciter_id}", response_model=ReciterDetail)
async def get_reciter(reciter_id: int, _user: UserId, catalog: QuranDep):
  return await catalog.get_reciter(reciter_id)


page_router = APIRouter(tags=["playlists"])
TEST_PAGE = Path(__file__).with_name("test_page.html")


@page_router.get("/playlist-test", include_in_schema=False)
async def test_page():
  if not get_settings().debug:
    raise HTTPException(status.HTTP_404_NOT_FOUND)
  return HTMLResponse(TEST_PAGE.read_text(encoding="utf-8"))
