from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_user
from app.core.db import get_session
from app.models import Trace, User
from app.schemas.llm import DailyMetricOut, MetricsOut, ModelMetricOut

router = APIRouter(prefix="/metrics", tags=["metrics"])
Session = Annotated[AsyncSession, Depends(get_session)]
CurrentUser = Annotated[User, Depends(require_user)]


def _percentile(sorted_values: list[int], pct: float) -> float | None:
    if not sorted_values:
        return None
    if len(sorted_values) == 1:
        return float(sorted_values[0])
    rank = (len(sorted_values) - 1) * pct
    low = int(rank)
    high = min(low + 1, len(sorted_values) - 1)
    weight = rank - low
    return round(sorted_values[low] * (1 - weight) + sorted_values[high] * weight, 1)


@router.get("", response_model=MetricsOut)
async def get_metrics(
    session: Session,
    user: CurrentUser,
    days: int = Query(default=14, ge=1, le=90),
    include_demo: bool = Query(default=True),
) -> MetricsOut:
    now = datetime.now(UTC)
    start_day = (now - timedelta(days=days - 1)).date()
    since = datetime(start_day.year, start_day.month, start_day.day, tzinfo=UTC)

    ownership = Trace.user_id == user.id
    total_all_time = await session.scalar(select(func.count(Trace.id)).where(ownership)) or 0

    query = select(
        Trace.model,
        Trace.status,
        Trace.cost,
        Trace.latency_ms,
        Trace.is_demo,
        Trace.created_at,
    ).where(Trace.created_at >= since, ownership)
    if not include_demo:
        query = query.where(Trace.is_demo.is_(False))

    rows = (await session.execute(query)).all()

    total_requests = len(rows)
    successful_requests = 0
    failed_requests = 0
    demo_requests = 0
    latencies: list[int] = []
    costs: list[float] = []

    daily_buckets: dict[str, dict] = {
        (start_day + timedelta(days=offset)).isoformat(): {
            "requests": 0,
            "successful": 0,
            "failed": 0,
            "cost": 0.0,
        }
        for offset in range(days)
    }
    model_buckets: dict[str, dict] = defaultdict(
        lambda: {"requests": 0, "successful": 0, "failed": 0, "costs": [], "latencies": []}
    )

    for model, trace_status, cost, latency_ms, is_demo, created_at in rows:
        day_key = created_at.astimezone(UTC).date().isoformat() if created_at.tzinfo else (
            created_at.date().isoformat()
        )
        is_ok = trace_status == "success"
        if is_ok:
            successful_requests += 1
        else:
            failed_requests += 1
        if is_demo:
            demo_requests += 1
        latencies.append(latency_ms)
        if cost is not None:
            costs.append(cost)

        if day_key in daily_buckets:
            bucket = daily_buckets[day_key]
            bucket["requests"] += 1
            if is_ok:
                bucket["successful"] += 1
            else:
                bucket["failed"] += 1
            if cost is not None:
                bucket["cost"] += cost

        mb = model_buckets[model]
        mb["requests"] += 1
        if is_ok:
            mb["successful"] += 1
        else:
            mb["failed"] += 1
        mb["latencies"].append(latency_ms)
        if cost is not None:
            mb["costs"].append(cost)

    latencies.sort()
    daily = [
        DailyMetricOut(
            date=day_key,
            requests=b["requests"],
            successful=b["successful"],
            failed=b["failed"],
            cost=round(b["cost"], 6),
        )
        for day_key, b in daily_buckets.items()
    ]
    by_model = sorted(
        (
            ModelMetricOut(
                model=model,
                requests=mb["requests"],
                successful=mb["successful"],
                failed=mb["failed"],
                success_rate=round(mb["successful"] / mb["requests"] * 100, 1),
                cost=round(sum(mb["costs"]), 6) if mb["costs"] else None,
                p50_latency_ms=_percentile(sorted(mb["latencies"]), 0.5),
                p95_latency_ms=_percentile(sorted(mb["latencies"]), 0.95),
            )
            for model, mb in model_buckets.items()
        ),
        key=lambda item: (-item.requests, item.model),
    )

    return MetricsOut(
        days=days,
        include_demo=include_demo,
        total_requests=total_requests,
        successful_requests=successful_requests,
        failed_requests=failed_requests,
        demo_requests=demo_requests,
        total_traces_all_time=total_all_time,
        success_rate=(
            round(successful_requests / total_requests * 100, 1) if total_requests else None
        ),
        total_cost=round(sum(costs), 6) if costs else None,
        p50_latency_ms=_percentile(latencies, 0.5),
        p95_latency_ms=_percentile(latencies, 0.95),
        daily=daily,
        by_model=by_model,
    )
