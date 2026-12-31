import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.db import get_session
from app.models import Evaluation, Trace
from app.schemas.llm import EvaluationOut, TraceOut
from app.services.dispatch import queue_evaluation

router = APIRouter(prefix="/traces", tags=["traces"])
Session = Annotated[AsyncSession, Depends(get_session)]


async def _find(session: AsyncSession, trace_id: uuid.UUID) -> Trace:
    if trace := await session.get(Trace, trace_id):
        return trace
    raise HTTPException(404, "Trace not found. A new trace can take a moment to be saved.")


@router.get("/{trace_id}", response_model=TraceOut)
async def get_trace(trace_id: uuid.UUID, session: Session):
    return await _find(session, trace_id)


@router.post("/{trace_id}/evaluate", response_model=EvaluationOut, status_code=202)
async def evaluate(trace_id: uuid.UUID, session: Session):
    trace = await _find(session, trace_id)
    judge_model = get_settings().judge_model
    if not judge_model:
        raise HTTPException(503, "No judge model configured. Set JUDGE_MODEL in .env.")
    if trace.status != "success":
        raise HTTPException(409, "Only successful traces can be evaluated")
    evaluation = Evaluation(
        id=uuid.uuid4(), trace_id=trace.id, status="pending", judge_model=judge_model
    )
    session.add(evaluation)
    await session.commit()
    if not await queue_evaluation(str(evaluation.id)):
        evaluation.status, evaluation.error = "failed", "The task queue is unavailable"
        await session.commit()
    return evaluation
