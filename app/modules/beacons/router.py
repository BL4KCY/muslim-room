from fastapi import APIRouter, HTTPException, status

from app.dependences import SessionDep
from app.modules.beacons import service
from app.modules.beacons.schema import (
  BeaconCreate,
  BeaconDetectionResponse,
  BeaconPatch,
  BeaconResponse,
  BeaconUpdate,
)
from app.modules.playlists.router import UserId, run_db

router = APIRouter(prefix="/beacons", tags=["beacons"])


@router.post("", response_model=BeaconResponse, status_code=status.HTTP_201_CREATED)
async def create_beacon(body: BeaconCreate, user_id: UserId, session: SessionDep):
  return await run_db(session, service.create_beacon, user_id, body)


@router.get("/detect", response_model=BeaconDetectionResponse)
async def detect_beacon(
  uuid: str,
  major: int,
  minor: int,
  user_id: UserId,
  session: SessionDep,
):
  if uuid is None or major is None or minor is None:
    raise HTTPException(
      status.HTTP_400_BAD_REQUEST, detail="uuid, major and minor required"
    )
  result = await run_db(session, service.detect_beacon, user_id, uuid, major, minor)
  return result


@router.get("", response_model=list[BeaconResponse])
async def get_beacons(user_id: UserId, session: SessionDep):
  return await run_db(session, service.get_beacons, user_id)


@router.get("/{beacon_id}", response_model=BeaconResponse)
async def get_beacon_by_id(beacon_id: int, user_id: UserId, session: SessionDep):
  result = await run_db(session, service.get_beacon_by_id, user_id, beacon_id)
  if result is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="beacon not found")
  return result


@router.put("/{beacon_id}", response_model=BeaconResponse)
async def update_beacon(
  beacon_id: int, user_id: UserId, session: SessionDep, body: BeaconUpdate
):
  result = await run_db(session, service.update_beacon, user_id, beacon_id, body)
  if result is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="beacon not found")
  return result


@router.patch("/{beacon_id}", response_model=BeaconResponse)
async def patch_beacon(
  beacon_id: int, user_id: UserId, session: SessionDep, body: BeaconPatch
):
  result = await run_db(session, service.patch_beacon, user_id, beacon_id, body)
  if result is None:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="beacon not found")
  return result


@router.delete("/{beacon_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_beacon(beacon_id: int, user_id: UserId, session: SessionDep):
  deleted = await run_db(session, service.delete_beacon, user_id, beacon_id)
  if not deleted:
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="beacon not found")
  return {"detail": "deleted"}
