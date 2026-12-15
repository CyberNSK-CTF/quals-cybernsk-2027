from fastapi import APIRouter

from app.v1 import v1

router = APIRouter(prefix="/api")

router.include_router(v1.router)
