from fastapi import APIRouter, Depends

from app.policy import require_service
from app.v1 import health, totp

router = APIRouter(prefix="/v1")
router.include_router(totp.router, dependencies=[Depends(require_service)])
router.include_router(health.router, dependencies=[Depends(require_service)])
