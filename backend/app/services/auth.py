import logging
import hashlib, secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import hash_password, verify_password
from app.models import User

logger = logging.getLogger(__name__)


async def ensure_demo_user(session: AsyncSession, settings: Settings) -> User | None:
    email = settings.demo_user_email.strip().lower()
    password = settings.demo_user_password
    if not email or not password:
        return None
    existing = await session.scalar(select(User).where(User.email == email))
    if existing:
        return existing
    user = User(email=email, password_hash=hash_password(password))
    session.add(user)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        return await session.scalar(select(User).where(User.email == email))
    await session.refresh(user)
    logger.info("Created demo user %s", email)
    return user


async def authenticate_user(session: AsyncSession, email: str, password: str) -> User | None:
    normalized = email.strip().lower()
    user = await session.scalar(select(User).where(User.email == normalized))
    if user is None or user.status != "active":
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user

def new_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(32)
    return raw, hashlib.sha256(raw.encode()).hexdigest()

def token_hash(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
