import logging

from fastapi import APIRouter, Response, status
from redis.asyncio import Redis
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import engine
from app.schemas.health import Health, Readiness

router = APIRouter(tags=["health"])
logger = logging.getLogger(__name__)


async def check_database() -> bool:
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
        return True
    except Exception:
        logger.exception("Database check failed")
        return False


async def check_redis() -> bool:
    client = Redis.from_url(get_settings().redis_url, socket_connect_timeout=2, socket_timeout=2)
    try:
        await client.ping()
        return True
    except Exception:
        logger.exception("Redis check failed")
        return False
    finally:
        await client.aclose()


@router.get("/health", response_model=Health)
async def health() -> Health:
    return Health(mock_llm=get_settings().mock_llm)


@router.get("/health/ready", response_model=Readiness)
async def ready(response: Response) -> Readiness:
    database, redis = await check_database(), await check_redis()
    ok = database and redis
    if not ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return Readiness(status="ok" if ok else "unavailable", database=database, redis=redis)
