from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class ServiceStatusDTO(BaseModel):
    name: str
    status: Literal["up", "down"]
    started_at: datetime | None = None
    uptime_seconds: int | None = None


class MetricsDTO(BaseModel):
    generated_at: datetime
    services: list[ServiceStatusDTO]
