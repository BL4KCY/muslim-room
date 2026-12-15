from fastapi import APIRouter

from app.modules.auth.router import router as auth_router
from app.modules.playlists.router import page_router, quran_router
from app.modules.playlists.router import router as playlists_router
from app.modules.realtime.ws import router as ws_router
from app.modules.trackvote.router import page_router as trackvote_page_router
from app.modules.trackvote.router import router as trackvote_router
from app.modules.users.router import router as users_router

router = APIRouter(prefix="/v1")

router.include_router(auth_router)
router.include_router(users_router)
router.include_router(ws_router)
router.include_router(playlists_router)
router.include_router(quran_router)
router.include_router(page_router)
router.include_router(trackvote_router)
router.include_router(trackvote_page_router)
