from datetime import datetime, UTC

from fastapi import APIRouter
from starlette import status
from starlette.requests import Request

from app.v1.dto.health import HealthResponse

router = APIRouter(prefix="/health", tags=["Health"])


@router.get(
    "",
    summary="Время запуска сервиса",
    response_model=HealthResponse,
    status_code=status.HTTP_200_OK,
)
async def health(request: Request):
    started_at = request.app.state.started_at
    return HealthResponse(
        started_at=started_at,
        uptime_seconds=int((datetime.now(UTC) - started_at).total_seconds()),
    )
