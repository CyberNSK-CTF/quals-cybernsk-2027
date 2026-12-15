import hmac
import logging
import os
from datetime import datetime, timedelta, UTC

import pyotp
from fastapi import Depends
from sqlalchemy.exc import IntegrityError

from app.repository.totp import TOTPSecretRepository, get_totp_repository

TOTP_ISSUER = os.getenv("TOTP_ISSUER", "CTF2026")

VALID_WINDOW = 1
MAX_FAILED_ATTEMPTS = 5
LOCK_DURATION = timedelta(minutes=15)


class TOTPAlreadyEnrolledException(ValueError): ...


class TOTPService:
    def __init__(self, repository: TOTPSecretRepository):
        self.__repository = repository

        self.__logger = logging.getLogger(__name__)

    @staticmethod
    def __match_counter(secret: str, code: str, now: datetime) -> int | None:
        totp = pyotp.TOTP(secret)
        current = totp.timecode(now)

        for counter in range(current - VALID_WINDOW, current + VALID_WINDOW + 1):
            if hmac.compare_digest(totp.generate_otp(counter), code):
                return counter
        return None

    async def enroll(self, username: str) -> tuple[str, str]:
        if await self.__repository.get_by_username(username):
            raise TOTPAlreadyEnrolledException("TOTP already enrolled")

        secret = pyotp.random_base32()

        try:
            await self.__repository.create_secret(username=username, secret=secret)
            await self.__repository.commit()
        except IntegrityError as exc:
            await self.__repository.rollback()
            raise TOTPAlreadyEnrolledException("TOTP already enrolled") from exc

        uri = pyotp.TOTP(secret).provisioning_uri(
            name=username, issuer_name=TOTP_ISSUER
        )
        return secret, uri

    async def verify(self, username: str, code: str) -> bool:
        entity = await self.__repository.get_by_username_for_update(username)
        if not entity:
            return False

        now = datetime.now(UTC)
        if entity.locked_until and entity.locked_until > now:
            self.__logger.info(f"User '{username}' TOTP is locked")
            await self.__repository.rollback()
            return False

        counter = self.__match_counter(entity.secret, code, now)
        if counter is None or counter <= entity.last_used_counter:
            entity.failed_attempts += 1
            if entity.failed_attempts >= MAX_FAILED_ATTEMPTS:
                entity.failed_attempts = 0
                entity.locked_until = now + LOCK_DURATION
            await self.__repository.commit()
            return False

        entity.last_used_counter = counter
        entity.failed_attempts = 0
        await self.__repository.commit()
        return True


def get_totp_service(
    repository: TOTPSecretRepository = Depends(get_totp_repository),
) -> TOTPService:
    return TOTPService(repository)
