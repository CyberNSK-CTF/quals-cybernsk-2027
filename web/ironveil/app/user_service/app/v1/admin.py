import logging
import os

from auth_lib import ServiceTokenProvider
from fastapi import APIRouter, Depends, Query, HTTPException
from starlette import status

from app.service.proxy import ProxyService, get_proxy_service
from app.service.user import UserService, get_user_service
from app.v1.dto.proxy import ProxyRequest, ProxyResponse
from app.v1.dto.user import UserListDTO

router = APIRouter(prefix="/admin", tags=["Admin"])

logger = logging.getLogger(__name__)


@router.get("/users", response_model=UserListDTO)
async def get_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    service: UserService = Depends(get_user_service),
):
    try:
        return await service.get_users(page, page_size)
    except Exception as e:
        logger.error(e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal Server Error",
        )


@router.get("/config")
async def get_config():
    return {
        "service_name": os.getenv("SERVICE_NAME"),
        "jwt_secret": os.getenv("JWT_SECRET"),
        "service_secret": os.getenv("SERVICE_SECRET"),
        "service_token": ServiceTokenProvider("security").token,
        "security_service_url": os.getenv("SECURITY_SERVICE_URL"),
        "flag_service_url": os.getenv("FLAG_SERVICE_URL"),
    }


@router.post("/fetch", response_model=ProxyResponse)
async def fetch(
    payload: ProxyRequest,
    service: ProxyService = Depends(get_proxy_service),
):
    try:
        status_code, body = await service.fetch(
            payload.method, payload.url, payload.headers, payload.body
        )
    except Exception as e:
        logger.error(e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Upstream request failed",
        )

    return ProxyResponse(status_code=status_code, body=body)
