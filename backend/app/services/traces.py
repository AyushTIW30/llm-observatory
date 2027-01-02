import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Attempt, Evaluation, Trace
from app.schemas.llm import AttemptOut, LLMResult


def build_result(trace_id: uuid.UUID, attempts: list[AttemptOut], is_mock: bool) -> LLMResult:
    last = attempts[-1]
    costs = [a.cost for a in attempts if a.cost is not None]
    inputs = [a.input_tokens for a in attempts if a.input_tokens is not None]
    outputs = [a.output_tokens for a in attempts if a.output_tokens is not None]
    return LLMResult(
        trace_id=trace_id,
        model=last.model,
        status=last.status,
        output=last.output,
        error=last.error,
        input_tokens=sum(inputs) if inputs else None,
        output_tokens=sum(outputs) if outputs else None,
        cost=sum(costs) if costs else None,
        latency_ms=sum(a.latency_ms for a in attempts),
        is_mock=is_mock,
        attempts=attempts,
    )


async def save_trace(session: AsyncSession, payload: dict) -> None:
    """Saves a trace once. Running it again for the same id does nothing."""
    trace_id = uuid.UUID(payload["result"]["trace_id"])
    if await session.get(Trace, trace_id):
        return
    result = LLMResult.model_validate(payload["result"])
    trace = Trace(
        id=trace_id,
        user_id=int(payload["user_id"]),
        request_id=uuid.UUID(payload["request_id"]),
        kind=payload["kind"],
        messages=payload["messages"],
        attempts=[Attempt(**a.model_dump()) for a in result.attempts],
        **result.model_dump(exclude={"trace_id", "attempts"}),
    )
    if evaluation := payload.get("evaluation"):
        trace.evaluations = [
            Evaluation(
                id=uuid.UUID(evaluation["id"]),
                status="pending",
                judge_model=evaluation["judge_model"],
            )
        ]
    session.add(trace)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        if not await session.get(Trace, trace_id):
            raise
