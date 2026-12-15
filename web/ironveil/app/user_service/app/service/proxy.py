import httpx


class ProxyService:
    async def fetch(
        self, method: str, url: str, headers: dict[str, str], body: str | None
    ) -> tuple[int, str]:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.request(
                method, url, headers=headers, content=body
            )
            return response.status_code, response.text


async def get_proxy_service() -> ProxyService:
    return ProxyService()
