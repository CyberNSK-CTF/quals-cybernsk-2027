import os

from fastapi import APIRouter
from starlette import status

from app.v1.dto.flag import FlagResponse

router = APIRouter(prefix="/flag", tags=["Flag"])

FLAG = os.getenv("FLAG", "")


@router.get(
    "",
    summary="Выдаёт флаг",
    response_model=FlagResponse,
    status_code=status.HTTP_200_OK,
)
async def flag():
    return FlagResponse(flag=FLAG)
