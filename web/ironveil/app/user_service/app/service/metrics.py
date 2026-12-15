import logging
from datetime import datetime, UTC

from fastapi import Depends
from starlette.requests import Request

from app.client.security import SecurityClient, get_security_client
from app.v1.dto.metrics import MetricsDTO, ServiceStatusDTO


class MetricsService:
    def __init__(self, started_at: datetime, security_client: SecurityClient):
        self.__started_at = started_at
        self.__security_client = security_client

        self.__logger = logging.getLogger(__name__)

    @staticmethod
    def __up(name: str, started_at: datetime) -> ServiceStatusDTO:
        uptime = int((datetime.now(UTC) - started_at).total_seconds())
        return ServiceStatusDTO(
            name=name, status="up", started_at=started_at, uptime_seconds=uptime
        )

    async def __security(self) -> ServiceStatusDTO:
        try:
            data = await self.__security_client.health()
            started_at = datetime.fromisoformat(data["started_at"])
            return self.__up("security_service", started_at)
        except Exception as e:
            self.__logger.warning("security_service health check failed: %s", e)
            return ServiceStatusDTO(name="security_service", status="down")

    async def collect(self) -> MetricsDTO:
        return MetricsDTO(
            generated_at=datetime.now(UTC),
            services=[
                self.__up("user_service", self.__started_at),
                await self.__security(),
            ],
        )


async def get_metrics_service(
    request: Request,
    security_client: SecurityClient = Depends(get_security_client),
) -> MetricsService:
    return MetricsService(request.app.state.started_at, security_client)
