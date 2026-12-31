import math
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_user
from app.core.config import get_settings
from app.core.db import get_session
from app.models import Evaluation, Trace, User
from app.schemas.llm import EvaluationOut, TraceListOut, TraceOut, TraceSummaryOut
from app.services.dispatch import queue_evaluation

router = APIRouter(prefix="/traces", tags=["traces"])
Session = Annotated[AsyncSession, Depends(get_session)]
CurrentUser = Annotated[User, Depends(require_user)]


def _prompt_preview(messages: list) -> str:
    for msg in messages:
        if isinstance(msg, dict) and msg.get("role") == "user" and msg.get("content"):
            text = str(msg["content"]).strip().replace("\n", " ")
            return f"{text[:117]}..." if len(text) > 120 else text
    if messages and isinstance(messages[0], dict) and messages[0].get("content"):
        text = str(messages[0]["content"]).strip().replace("\n", " ")
        return f"{text[:117]}..." if len(text) > 120 else text
    return "(empty prompt)"


async def _find(session: AsyncSession, trace_id: uuid.UUID, user_id: int) -> Trace:
    if trace := await session.scalar(
        select(Trace).where(Trace.id == trace_id, Trace.user_id == user_id)
    ):
        return trace
    raise HTTPException(404, "Trace not found. A new trace can take a moment to be saved.")


@router.get("", response_model=TraceListOut)
async def list_traces(
    session: Session,
    user: CurrentUser,
    status: Literal["success", "failed"] | None = Query(default=None),
    kind: Literal["chat", "compare"] | None = Query(default=None),
    model: str | None = Query(default=None, max_length=200),
    is_demo: bool | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    days: int | None = Query(default=None, ge=1, le=365),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> TraceListOut:
    filters = [Trace.user_id == user.id]
    if status is not None:
        filters.append(Trace.status == status)
    if kind is not None:
        filters.append(Trace.kind == kind)
    if model:
        filters.append(Trace.model == model)
    if is_demo is not None:
        filters.append(Trace.is_demo.is_(is_demo))
    if days is not None:
        since = datetime.now(UTC) - timedelta(days=days)
        filters.append(Trace.created_at >= since)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        filters.append(
            or_(
                cast(Trace.id, String).ilike(pattern),
                Trace.model.ilike(pattern),
                Trace.output.ilike(pattern),
                Trace.error.ilike(pattern),
                cast(Trace.messages, String).ilike(pattern),
            )
        )

    total = (
        await session.scalar(select(func.count(Trace.id)).where(*filters)) or 0
    )
    rows = list(
        await session.scalars(
            select(Trace)
            .where(*filters)
            .order_by(Trace.created_at.desc(), Trace.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    items = [
        TraceSummaryOut(
            id=trace.id,
            request_id=trace.request_id,
            kind=trace.kind,
            prompt_preview=_prompt_preview(trace.messages),
            model=trace.model,
            status=trace.status,
            error=trace.error,
            input_tokens=trace.input_tokens,
            output_tokens=trace.output_tokens,
            cost=trace.cost,
            latency_ms=trace.latency_ms,
            is_mock=trace.is_mock,
            is_demo=trace.is_demo,
            attempt_count=len(trace.attempts),
            latest_evaluation=(
                EvaluationOut.model_validate(trace.evaluations[-1])
                if trace.evaluations
                else None
            ),
            created_at=trace.created_at,
        )
        for trace in rows
    ]
    total_pages = max(1, math.ceil(total / page_size)) if total else 1
    return TraceListOut(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/{trace_id}", response_model=TraceOut)
async def get_trace(trace_id: uuid.UUID, session: Session, user: CurrentUser):
    return await _find(session, trace_id, user.id)


@router.post("/{trace_id}/evaluate", response_model=EvaluationOut, status_code=202)
async def evaluate(trace_id: uuid.UUID, session: Session, user: CurrentUser):
    trace = await _find(session, trace_id, user.id)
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
