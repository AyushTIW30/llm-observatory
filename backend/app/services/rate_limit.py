"""Fixed-window Redis rate limiter. Fails open if Redis is temporarily unavailable."""

import logging
import time

from redis.asyncio import Redis

from app.core.config import Settings

logger = logging.getLogger(__name__)

WINDOW_SECONDS = 60


async def check_rate_limit(
    scope: str, identifier: str, limit: int, settings: Settings
) -> tuple[bool, int, int]:
    """Returns (allowed, remaining, retry_after_seconds)."""
    if limit <= 0:
        return True, 0, 0
    now = int(time.time())
    window = now // WINDOW_SECONDS
    retry_after = WINDOW_SECONDS - (now % WINDOW_SECONDS)
    key = f"rl:{scope}:{identifier}:{window}"
    client = Redis.from_url(settings.redis_url, socket_connect_timeout=2, socket_timeout=2)
    try:
        async with client.pipeline(transaction=True) as pipe:
            pipe.incr(key)
            pipe.expire(key, WINDOW_SECONDS + 1)
            count, _ = await pipe.execute()
        allowed = int(count) <= limit
        remaining = max(0, limit - int(count))
        return allowed, remaining, retry_after
    except Exception:
        logger.warning("Rate limiter unavailable for %s; allowing request", key, exc_info=True)
        return True, limit, 0
    finally:
        await client.aclose()
