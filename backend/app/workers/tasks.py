import asyncio
import uuid

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import get_settings
from app.services import judge, traces
from app.workers.celery_app import celery


def _run(work) -> None:
    async def main() -> None:
        # A new engine per task: asyncio connections cannot move between event loops.
        engine = create_async_engine(get_settings().database_url, poolclass=NullPool)
        try:
            async with async_sessionmaker(engine, expire_on_commit=False)() as session:
                await work(session)
        finally:
            await engine.dispose()

    asyncio.run(main())


@celery.task(autoretry_for=(Exception,), retry_backoff=True, max_retries=5)
def save_trace(payload: dict) -> None:
    _run(lambda session: traces.save_trace(session, payload))
    if evaluation := payload.get("evaluation"):
        evaluate_trace.delay(evaluation["id"])


@celery.task(autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def evaluate_trace(evaluation_id: str) -> None:
    _run(lambda session: judge.evaluate(session, uuid.UUID(evaluation_id), get_settings()))
