"""Hands work to Celery, and keeps the request working when the queue is down."""

import asyncio
import logging

from app.core.db import SessionLocal
from app.services import traces
from app.workers import tasks

logger = logging.getLogger(__name__)


async def _enqueue(task, argument) -> bool:
    try:
        await asyncio.to_thread(task.apply_async, args=[argument], retry=False)
        return True
    except Exception:
        logger.exception("Could not queue %s", task.name)
        return False


async def record_trace(payload: dict) -> None:
    if await _enqueue(tasks.save_trace, payload):
        return
    try:
        async with SessionLocal() as session:
            await traces.save_trace(session, payload)
    except Exception:
        # The caller already has a good answer; losing the trace must not fail the request.
        logger.exception("Could not save trace %s", payload["result"]["trace_id"])


async def queue_evaluation(evaluation_id: str) -> bool:
    return await _enqueue(tasks.evaluate_trace, evaluation_id)
