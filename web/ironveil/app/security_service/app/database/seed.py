import logging
import os

from sqlalchemy.exc import IntegrityError

from app.dependency.session import SessionMaker
from app.repository.totp import TOTPSecretRepository

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_TOTP_SECRET = os.getenv("ADMIN_TOTP_SECRET")

logger = logging.getLogger(__name__)


async def seed_admin_totp():
    if not ADMIN_TOTP_SECRET:
        logger.warning("ADMIN_TOTP_SECRET is not set, admin TOTP seeding skipped")
        return

    async with SessionMaker() as session:
        repository = TOTPSecretRepository(session)

        if await repository.get_by_username(ADMIN_USERNAME):
            return

        try:
            await repository.create_secret(
                username=ADMIN_USERNAME, secret=ADMIN_TOTP_SECRET
            )
            await repository.commit()
        except IntegrityError:
            await repository.rollback()
            return

        logger.info("Admin '%s' TOTP created", ADMIN_USERNAME)
