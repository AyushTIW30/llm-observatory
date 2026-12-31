import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated, Literal

import jwt
from fastapi import Depends, Header, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.db import get_session
from app.core.security import API_KEY_PREFIX, decode_access_token, hash_api_key
from app.models import ApiKey, User
from app.services import rate_limit

SessionDep = Annotated[AsyncSession, Depends(get_session)]


@dataclass
class Caller:
    user_id: int
    auth_type: Literal["jwt", "api_key"]
    api_key_id: uuid.UUID | None = None

    @property
    def rate_limit_id(self) -> str:
        if self.auth_type == "api_key" and self.api_key_id is not None:
            return f"key:{self.api_key_id}"
        return f"user:{self.user_id}"


def _extract_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    return parts[1].strip() or None


def _unauthorized(detail: str = "Authentication required") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _decode_user_id(token: str, settings: Settings) -> int:
    try:
        payload = decode_access_token(token, settings)
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise _unauthorized("Invalid or expired token") from exc


async def require_user(
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    token = _extract_bearer(authorization)
    if not token:
        raise _unauthorized()
    if token.startswith(API_KEY_PREFIX):
        raise _unauthorized("A user session token is required for this endpoint")
    user_id = _decode_user_id(token, get_settings())
    user = await session.get(User, user_id)
    if user is None or user.status != "active":
        raise _unauthorized("User account not found")
    return user


async def _authenticate_api_key(session: AsyncSession, raw_key: str) -> Caller:
    key_hash = hash_api_key(raw_key)
    api_key = await session.scalar(select(ApiKey).where(ApiKey.key_hash == key_hash))
    user = await session.get(User, api_key.user_id) if api_key else None
    if (
        api_key is None
        or api_key.revoked_at is not None
        or user is None
        or user.status != "active"
    ):
        raise _unauthorized("Invalid or revoked API key")
    api_key.last_used_at = datetime.now(UTC)
    await session.commit()
    return Caller(user_id=api_key.user_id, auth_type="api_key", api_key_id=api_key.id)


async def require_caller(
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    x_api_key: Annotated[str | None, Header()] = None,
) -> Caller:
    if x_api_key:
        return await _authenticate_api_key(session, x_api_key.strip())
    token = _extract_bearer(authorization)
    if not token:
        raise _unauthorized("Provide a Bearer token or X-API-Key header")
    if token.startswith(API_KEY_PREFIX):
        return await _authenticate_api_key(session, token)
    user_id = _decode_user_id(token, get_settings())
    user = await session.get(User, user_id)
    if user is None or user.status != "active":
        raise _unauthorized("User account not found")
    return Caller(user_id=user.id, auth_type="jwt")


async def enforce_caller_rate_limit(
    caller: Annotated[Caller, Depends(require_caller)],
    response: Response,
) -> Caller:
    settings = get_settings()
    allowed, remaining, retry_after = await rate_limit.check_rate_limit(
        "llm", caller.rate_limit_id, settings.rate_limit_per_minute, settings
    )
    response.headers["X-RateLimit-Limit"] = str(settings.rate_limit_per_minute)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Try again shortly.",
            headers={
                "Retry-After": str(retry_after),
                "X-RateLimit-Limit": str(settings.rate_limit_per_minute),
                "X-RateLimit-Remaining": "0",
            },
        )
    return caller
