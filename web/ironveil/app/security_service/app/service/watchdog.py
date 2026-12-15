import asyncio
import logging
import os

import httpx

WATCHDOG_ENABLED = os.getenv("WATCHDOG_ENABLED", "true").lower() not in {
    "0",
    "false",
    "no",
}
NODE_EXPORTER_HEALTH_URL = os.getenv(
    "NODE_EXPORTER_HEALTH_URL", "http://node_exporter:9100/metrics"
)
WATCHDOG_INTERVAL = float(os.getenv("WATCHDOG_INTERVAL", "2"))
WATCHDOG_FAILURES = int(os.getenv("WATCHDOG_FAILURES", "3"))
WATCHDOG_TIMEOUT = float(os.getenv("WATCHDOG_TIMEOUT", "1"))


class NodeExporterWatchdog:
    def __init__(self):
        self.__armed = False
        self.__failures = 0

        self.__logger = logging.getLogger(__name__)

    async def __probe(self, client: httpx.AsyncClient) -> bool:
        try:
            response = await client.get(
                NODE_EXPORTER_HEALTH_URL, timeout=WATCHDOG_TIMEOUT
            )
            return response.status_code == 200
        except httpx.HTTPError:
            return False

    async def run(self) -> None:
        async with httpx.AsyncClient() as client:
            while True:
                if await self.__probe(client):
                    self.__armed = True
                    self.__failures = 0
                elif self.__armed:
                    self.__failures += 1
                    self.__logger.warning(
                        "node_exporter unreachable (%d/%d)",
                        self.__failures,
                        WATCHDOG_FAILURES,
                    )
                    if self.__failures >= WATCHDOG_FAILURES:
                        self.__logger.warning(
                            "node_exporter down, restarting security_service"
                        )
                        os._exit(1)

                await asyncio.sleep(WATCHDOG_INTERVAL)


async def start_watchdog() -> asyncio.Task | None:
    if not WATCHDOG_ENABLED:
        return None

    return asyncio.create_task(NodeExporterWatchdog().run())
