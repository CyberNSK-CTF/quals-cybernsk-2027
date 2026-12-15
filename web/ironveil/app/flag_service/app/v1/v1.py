from fastapi import APIRouter, Depends

from app.policy import require_flag
from app.v1 import flag

router = APIRouter(prefix="/v1")
router.include_router(flag.router, dependencies=[Depends(require_flag)])
