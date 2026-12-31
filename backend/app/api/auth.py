import logging
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_user
from app.core.config import get_settings
from app.core.db import get_session
from app.core.security import create_access_token, hash_password
from app.models import User
from app.schemas.auth import (
    LoginRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    RegisterRequest,
    TokenRequest,
    TokenResponse,
    UserOut,
)
from app.services import rate_limit
from app.services.auth import authenticate_user, new_token, token_hash

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])
Session = Annotated[AsyncSession, Depends(get_session)]
CurrentUser = Annotated[User, Depends(require_user)]

@router.post("/register", response_model=UserOut, status_code=201)
async def register(body: RegisterRequest, session: Session) -> User:
    email = body.email.strip().lower()
    if await session.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "Email is already registered")
    raw, hashed = new_token()
    user = User(
        email=email,
        password_hash=hash_password(body.password),
        verification_token_hash=hashed,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    logger.info("Verification token generated for %s", email)
    return user

@router.post("/verify-email")
async def verify_email(body: TokenRequest, session: Session) -> dict:
    user = await session.scalar(
        select(User).where(User.verification_token_hash == token_hash(body.token))
    )
    if user is None:
        raise HTTPException(400, "Invalid verification token")
    user.email_verified = True
    user.verification_token_hash = None
    await session.commit()
    return {"verified": True}

@router.post("/forgot-password")
async def forgot_password(body: PasswordResetRequest, session: Session) -> dict:
    user = await session.scalar(select(User).where(User.email == body.email.strip().lower()))
    if user:
        _raw, hashed = new_token()
        user.reset_token_hash = hashed
        user.reset_token_expires_at = datetime.now(UTC) + timedelta(hours=1)
        await session.commit()
        logger.info("Password reset token generated for %s", user.email)
    return {"message": "If the account exists, reset instructions were sent."}

@router.post("/reset-password")
async def reset_password(body: PasswordResetConfirm, session: Session) -> dict:
    user = await session.scalar(
        select(User).where(User.reset_token_hash == token_hash(body.token))
    )
    if (
        user is None
        or not user.reset_token_expires_at
        or user.reset_token_expires_at < datetime.now(UTC)
    ):
        raise HTTPException(400, "Invalid or expired reset token")
    user.password_hash = hash_password(body.password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    await session.commit()
    return {"reset": True}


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
