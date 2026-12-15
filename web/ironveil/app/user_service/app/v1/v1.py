from fastapi import APIRouter, Depends

from app.policy import require_admin, require_user
from app.v1 import auth, user, admin, metrics

router = APIRouter(prefix="/v1")
router.include_router(auth.router)
router.include_router(metrics.router)
router.include_router(user.router, dependencies=[Depends(require_user)])
router.include_router(admin.router, dependencies=[Depends(require_admin)])
