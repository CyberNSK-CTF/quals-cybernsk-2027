import os
from datetime import datetime, timedelta, UTC
from typing import Generator
from uuid import uuid4

import httpx

from auth_lib.jwt_handle import encode_service_token

SERVICE_NAME = os.getenv("SERVICE_NAME")

SERVICE_TOKEN_TTL = timedelta(minutes=5)
REFRESH_MARGIN = timedelta(seconds=30)


class ServiceTokenProvider:
    def __init__(self, audience: str, scope: str = "kind:service"):
        self.__audience = audience
        self.__scope = f"{scope} service:{SERVICE_NAME}"

        self.__token: str | None = None
        self.__expires_at: datetime | None = None

    def __issue(self) -> tuple[str, datetime]:
        now = datetime.now(UTC)
        expires_at = now + SERVICE_TOKEN_TTL

        payload = {
            "sub": SERVICE_NAME,
            "aud": self.__audience,
            "scope": self.__scope,
            "iat": now,
            "nbf": now,
            "exp": expires_at,
            "type": "service",
            "jti": str(uuid4()),
        }

        return encode_service_token(payload), expires_at

    @property
    def token(self) -> str:
        if not self.__token or datetime.now(UTC) >= self.__expires_at - REFRESH_MARGIN:
            self.__token, self.__expires_at = self.__issue()

        return self.__token


class ServiceAuth(httpx.Auth):
    def __init__(self, provider: ServiceTokenProvider):
        self.__provider = provider

    def auth_flow(
        self, request: httpx.Request
    ) -> Generator[httpx.Request, httpx.Response, None]:
        request.headers["Authorization"] = f"Bearer {self.__provider.token}"
        yield request
