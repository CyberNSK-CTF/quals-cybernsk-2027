from pydantic import BaseModel, Field


class ProxyRequest(BaseModel):
    url: str
    method: str = "GET"
    headers: dict[str, str] = Field(default_factory=dict)
    body: str | None = None


class ProxyResponse(BaseModel):
    status_code: int
    body: str
