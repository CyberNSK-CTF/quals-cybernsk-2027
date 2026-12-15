import logging

from fastapi import APIRouter, Depends, HTTPException
from starlette import status

from app.service.totp import (
    TOTPAlreadyEnrolledException,
    TOTPService,
    get_totp_service,
)
from app.v1.dto.totp import (
    EnrollRequest,
    EnrollResponse,
    VerifyRequest,
    VerifyResponse,
)

router = APIRouter(prefix="/totp", tags=["TOTP"])

logger = logging.getLogger(__name__)


@router.post(
    "/enroll",
    summary="Регистрация TOTP секрета",
    response_model=EnrollResponse,
    status_code=status.HTTP_201_CREATED,
)
async def enroll(
    payload: EnrollRequest,
    service: TOTPService = Depends(get_totp_service),
):
    try:
        secret, uri = await service.enroll(payload.username)
    except TOTPAlreadyEnrolledException as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except Exception as e:
        logger.error(e)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return EnrollResponse(secret=secret, uri=uri)


@router.post(
    "/verify",
    summary="Проверка TOTP кода",
    response_model=VerifyResponse,
    status_code=status.HTTP_200_OK,
)
async def verify(
    payload: VerifyRequest,
    service: TOTPService = Depends(get_totp_service),
):
    try:
        valid = await service.verify(payload.username, payload.code)
    except Exception as e:
        logger.error(e)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return VerifyResponse(valid=valid)
