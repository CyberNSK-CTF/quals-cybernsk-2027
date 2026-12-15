from fastapi import APIRouter, Depends
from starlette import status
from starlette.requests import Request

from app.dependency.limiter import ip_limiter
from app.service.metrics import MetricsService, get_metrics_service
from app.v1.dto.metrics import MetricsDTO

router = APIRouter(prefix="/metrics", tags=["Metrics"])


@router.get(
    "",
    summary="Uptime сервисов",
    response_model=MetricsDTO,
    status_code=status.HTTP_200_OK,
)
@ip_limiter.limit("5/second")
async def metrics(
    request: Request,
    service: MetricsService = Depends(get_metrics_service),
):
    return await service.collect()
