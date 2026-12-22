from fastapi import APIRouter

from app.modules.auth.router import router as auth_router
from app.modules.beacons.router import router as beacons_router
from app.modules.logs.router import router as logs_router
from app.modules.playlists.router import quran_router
from app.modules.playlists.router import router as playlists_router
from app.modules.realtime.ws import router as ws_router
from app.modules.trackvote.router import router as trackvote_router
from app.modules.users.router import router as users_router

router = APIRouter(prefix="/v1")
router.include_router(auth_router)
router.include_router(users_router)
router.include_router(ws_router)
router.include_router(playlists_router)
router.include_router(quran_router)
router.include_router(trackvote_router)
router.include_router(beacons_router)
router.include_router(logs_router)
