import logging

import httpx
from auth_lib import ServiceAuth, ServiceTokenProvider


class BaseClient:
    def __init__(self, base_url: str, audience: str, timeout: float = 3):
        self.__base_url = base_url
        self.__auth = ServiceAuth(ServiceTokenProvider(audience))
        self.__timeout = timeout

        self.__client: httpx.AsyncClient | None = None

        self.__logger = logging.getLogger(self.__class__.__name__)

    @property
    def client(self) -> httpx.AsyncClient:
        if not self.__client:
            self.__client = httpx.AsyncClient(
                base_url=self.__base_url,
                auth=self.__auth,
                timeout=self.__timeout,
                headers={"Accept": "application/json"},
            )

        return self.__client

    @property
    def logger(self) -> logging.Logger:
        return self.__logger

    async def close(self) -> None:
        if self.__client:
            await self.__client.aclose()
            self.__client = None
