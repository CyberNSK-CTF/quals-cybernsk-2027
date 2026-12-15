from auth_lib import Principal
from auth_lib.dependencies import get_principal
from fastapi import APIRouter, Depends, HTTPException
from starlette import status

from app.service.user import UserService, get_user_service
from app.v1.dto.user import UserDTO

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserDTO)
async def me(
    principal: Principal = Depends(get_principal),
    service: UserService = Depends(get_user_service),
):
    user = await service.get_by_id(principal.principal_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    return user
