from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_user
from app.core.config import get_settings
from app.core.db import get_session
from app.core.security import create_access_token
from app.models import User
from app.schemas.auth import LoginRequest, TokenResponse, UserOut
from app.services import rate_limit
from app.services.auth import authenticate_user

router = APIRouter(prefix="/auth", tags=["auth"])
Session = Annotated[AsyncSession, Depends(get_session)]
CurrentUser = Annotated[User, Depends(require_user)]


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, request: Request, session: Session) -> TokenResponse:
    settings = get_settings()
    client_ip = request.client.host if request.client else "unknown"
    allowed, _, retry_after = await rate_limit.check_rate_limit(
        "auth", client_ip, settings.auth_rate_limit_per_minute, settings
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many sign-in attempts. Try again shortly.",
            headers={"Retry-After": str(retry_after)},
        )
    user = await authenticate_user(session, body.email, body.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    token = create_access_token(user.id, user.email, settings)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout() -> Response:
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> User:
    return user
