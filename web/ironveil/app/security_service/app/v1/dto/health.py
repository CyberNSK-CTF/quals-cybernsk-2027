from datetime import datetime

from pydantic import BaseModel


class HealthResponse(BaseModel):
    started_at: datetime
    uptime_seconds: int
