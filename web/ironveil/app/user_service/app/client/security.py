import os

from app.client.base import BaseClient

SECURITY_SERVICE_URL = os.getenv("SECURITY_SERVICE_URL", "http://security_service:8000")


class SecurityClient(BaseClient):
    async def enroll_totp(self, username: str) -> tuple[str, str]:
        response = await self.client.post(
            "/api/v1/totp/enroll", json={"username": username}
        )
        response.raise_for_status()

        data = response.json()
        return data["secret"], data["uri"]

    async def verify_totp(self, username: str, code: str) -> bool:
        response = await self.client.post(
            "/api/v1/totp/verify", json={"username": username, "code": code}
        )
        response.raise_for_status()

        return response.json()["valid"]

    async def health(self) -> dict:
        response = await self.client.get("/api/v1/health", timeout=1)
        response.raise_for_status()

        return response.json()


security_client = SecurityClient(SECURITY_SERVICE_URL, audience="security")


async def get_security_client() -> SecurityClient:
    return security_client
