import logging
import os

import bcrypt
from auth_lib import UserRole
from sqlalchemy.exc import IntegrityError

from app.dependency.session import SessionMaker
from app.repository.user import UserRepository

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD")

logger = logging.getLogger(__name__)


async def seed_admin():
    if not ADMIN_PASSWORD:
        logger.warning("ADMIN_PASSWORD is not set, admin seeding skipped")
        return

    async with SessionMaker() as session:
        repository = UserRepository(session)

        if await repository.get_by_username(ADMIN_USERNAME):
            return

        password = bcrypt.hashpw(ADMIN_PASSWORD.encode("utf-8"), bcrypt.gensalt())

        try:
            await repository.create_user(
                username=ADMIN_USERNAME, password=password, role=UserRole.ADMIN
            )
            await repository.commit()
        except IntegrityError:
            await repository.rollback()
            return

        logger.info("Admin '%s' created", ADMIN_USERNAME)
