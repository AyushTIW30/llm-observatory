"""Idempotent seed script for realistic demo traces marked is_demo=True.

Usage:
    python -m app.seed             # seed only if no demo traces exist
    python -m app.seed --reset     # delete existing demo traces and re-seed
"""

import argparse
import asyncio
import logging
import random
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Attempt, Evaluation, Trace
from app.services.auth import ensure_demo_user
from app.services.gateway import estimate_cost

logger = logging.getLogger(__name__)

DEMO_SCENARIOS: list[tuple[str, str, int, int, int]] = [
    (
        "Summarize the Q3 revenue memo into three concise bullet points focusing on "
        "margin drivers.",
        "• Enterprise renewals rose 18% YoY, driving most net new ARR.\n"
        "• Gross margin expanded 2.1 points as inference caching reduced token spend.\n"
        "• Watch item: EMEA sales cycles lengthened by 11 days.",
        420,
        130,
        690,
    ),
    (
        "Explain what a circuit breaker does in a distributed system using a simple analogy.",
        "Like a household breaker that trips during an overload, a software circuit breaker pauses "
        "requests to a failing service after repeated errors. After a cooldown window it sends a "
        "probe request and only restores normal traffic once healthy.",
        48,
        118,
        540,
    ),
    (
        "Classify this support ticket into billing, bug, or feature request with urgency: "
        "'I was charged twice after upgrading my workspace plan.'",
        "Category: billing\nUrgency: high\n"
        "Recommended action: verify duplicate invoice charge and trigger refund.",
        52,
        44,
        360,
    ),
    (
        "Write a SQL query returning active customers with no orders in the past 90 days.",
        "SELECT c.id, c.email\nFROM customers c\n"
        "LEFT JOIN orders o ON o.customer_id = c.id "
        "AND o.created_at >= NOW() - INTERVAL '90 days'\n"
        "WHERE c.active = TRUE AND o.id IS NULL;",
        36,
        78,
        610,
    ),
    (
        "Extract invoice_number, due_date, and total_usd from: "
        "'INV-2049 due 2026-01-15 for $1,420.50 from Acme Cloud.'",
        '{"invoice_number": "INV-2049", "due_date": "2026-01-15", "total_usd": 1420.5}',
        44,
        34,
        430,
    ),
    (
        "Draft a short incident postmortem summary for a 12-minute Redis failover outage.",
        "Between 14:02 and 14:14 UTC, primary Redis failed over during a node upgrade. "
        "Background workers paused while the API stayed available by failing open. "
        "Follow-up: tighten sentinel health checks.",
        38,
        82,
        780,
    ),
    (
        "Rewrite this onboarding email so it is friendlier and under 60 words.",
        "Welcome to the workspace! Confirm your email, generate your first API key in Settings, "
        "and send a test request to see live traces appear in minutes. Reply anytime if you need "
        "help getting set up.",
        40,
        56,
        470,
    ),
    (
        "Detect PII in this text: 'Please reach out to jordan@example.com about order #8831.'",
        "PII detected: email address (contact information). No phone or government ID found.",
        35,
        28,
        290,
    ),
    (
        "Compare optimistic vs pessimistic locking in PostgreSQL in two sentences.",
        "Optimistic locking checks a version column on update and retries on conflict, fitting "
        "low-contention workloads. Pessimistic locking acquires row locks via "
        "SELECT ... FOR UPDATE up front, preventing conflicts when contention is high.",
        34,
        72,
        650,
    ),
    (
        "Suggest three structured logging fields to include on every LLM gateway call.",
        "Include trace_id (correlates retries and fallbacks), model (provider/model identifier), "
        "and latency_ms (end-to-end duration including backoff).",
        32,
        58,
        510,
    ),
]

DEMO_ERRORS = [
    "TimeoutError: Request exceeded 30.0s deadline",
    "RateLimitError: Upstream provider returned HTTP 429",
    "ServiceUnavailableError: Upstream provider returned HTTP 503",
]

DEMO_REASONS = [
    "Clear, accurate, and directly answers the prompt with concise structure.",
    "Accurate core explanation, though an extra concrete edge case would improve completeness.",
    "Well formatted and grounded in the supplied input with no extraneous claims.",
    "Directly addresses the task and respects the requested output constraints.",
]


async def seed_demo_traces(*, reset: bool = False, count: int = 42) -> int:
    settings = get_settings()
    models = settings.model_list or [
        "openai/gpt-6.1-terra",
        "anthropic/claude-haiku-5-5",
        "gemini/gemini-pro-latest",
    ]
    judge_model = settings.judge_model or models[0]
    rng = random.Random(42)
    now = datetime.now(UTC)

    async with SessionLocal() as session:
        demo_user = await ensure_demo_user(session, settings)
        if demo_user is None:
            raise RuntimeError("Demo user credentials must be configured to seed demo traces")
        if reset:
            await session.execute(
                delete(Trace).where(
                    Trace.is_demo.is_(True), Trace.user_id == demo_user.id
                )
            )
            await session.commit()
        existing = await session.scalar(
            select(func.count(Trace.id)).where(
                Trace.is_demo.is_(True), Trace.user_id == demo_user.id
            )
        ) or 0
        if existing > 0 and not reset:
            logger.info("Demo traces already present (%d); skipping seed", existing)
            return 0

        for idx in range(count):
            day_offset = rng.randint(0, 13)
            created_at = now - timedelta(
                days=day_offset,
                hours=rng.randint(0, 22),
                minutes=rng.randint(0, 59),
            )
            prompt, output, base_in, base_out, base_lat = DEMO_SCENARIOS[
                idx % len(DEMO_SCENARIOS)
            ]
            # Weight traffic toward the first few models for realistic distribution
            weights = [max(1, len(models) - i) for i in range(len(models))]
            primary_model = rng.choices(models, weights=weights, k=1)[0]
            kind = "compare" if idx % 6 == 0 else "chat"
            failed = idx % 11 == 4
            fell_back = (not failed) and kind == "chat" and len(models) > 1 and idx % 7 == 2

            attempts: list[Attempt] = []
            if failed:
                err = DEMO_ERRORS[idx % len(DEMO_ERRORS)]
                lat1 = base_lat + rng.randint(1500, 5000)
                attempts.append(
                    Attempt(
                        seq=1,
                        model=primary_model,
                        status="failed",
                        error=err,
                        input_tokens=0,
                        output_tokens=0,
                        cost=None,
                        latency_ms=lat1,
                    )
                )
                lat2 = base_lat + rng.randint(1500, 5000)
                attempts.append(
                    Attempt(
                        seq=2,
                        model=primary_model,
                        status="failed",
                        error=err,
                        input_tokens=0,
                        output_tokens=0,
                        cost=None,
                        latency_ms=lat2,
                    )
                )
                trace_status = "failed"
                final_model = primary_model
                final_output = None
                final_error = err
                in_tokens = 0
                out_tokens = 0
                total_cost = None
                total_latency = lat1 + lat2
            elif fell_back:
                backup = next((m for m in models if m != primary_model), primary_model)
                err = DEMO_ERRORS[idx % len(DEMO_ERRORS)]
                lat1 = rng.randint(900, 2400)
                lat2 = max(180, int(base_lat * rng.uniform(0.75, 1.35)))
                in_tokens = base_in + rng.randint(-8, 40)
                out_tokens = base_out + rng.randint(-6, 30)
                cost = estimate_cost(backup, in_tokens, out_tokens)
                attempts.append(
                    Attempt(
                        seq=1,
                        model=primary_model,
                        status="failed",
                        error=err,
                        input_tokens=0,
                        output_tokens=0,
                        cost=None,
                        latency_ms=lat1,
                    )
                )
                attempts.append(
                    Attempt(
                        seq=2,
                        model=backup,
                        status="success",
                        output=output,
                        input_tokens=in_tokens,
                        output_tokens=out_tokens,
                        cost=cost,
                        latency_ms=lat2,
                    )
                )
                trace_status = "success"
                final_model = backup
                final_output = output
                final_error = None
                total_cost = cost
                total_latency = lat1 + lat2
            else:
                in_tokens = max(10, base_in + rng.randint(-8, 45))
                out_tokens = max(10, base_out + rng.randint(-6, 35))
                lat = max(120, int(base_lat * rng.uniform(0.65, 1.45)))
                cost = estimate_cost(primary_model, in_tokens, out_tokens)
                attempts.append(
                    Attempt(
                        seq=1,
                        model=primary_model,
                        status="success",
                        output=output,
                        input_tokens=in_tokens,
                        output_tokens=out_tokens,
                        cost=cost,
                        latency_ms=lat,
                    )
                )
                trace_status = "success"
                final_model = primary_model
                final_output = output
                final_error = None
                total_cost = cost
                total_latency = lat

            trace_id = uuid.UUID(int=rng.getrandbits(128), version=4)
            trace = Trace(
                id=trace_id,
                user_id=demo_user.id,
                request_id=uuid.UUID(int=rng.getrandbits(128), version=4),
                kind=kind,
                messages=[{"role": "user", "content": prompt}],
                output=final_output,
                model=final_model,
                status=trace_status,
                error=final_error,
                input_tokens=in_tokens,
                output_tokens=out_tokens,
                cost=total_cost,
                latency_ms=total_latency,
                is_mock=True,
                is_demo=True,
                created_at=created_at,
                attempts=attempts,
            )
            if trace_status == "success" and idx % 2 == 0:
                trace.evaluations = [
                    Evaluation(
                        id=uuid.UUID(int=rng.getrandbits(128), version=4),
                        status="success",
                        judge_model=judge_model,
                        relevance=rng.choice([4, 4, 5, 5, 3]),
                        correctness=rng.choice([4, 4, 5, 3]),
                        completeness=rng.choice([3, 4, 4, 5]),
                        reason=DEMO_REASONS[idx % len(DEMO_REASONS)],
                        cost=estimate_cost(judge_model, 180, 45),
                        created_at=created_at + timedelta(seconds=8),
                    )
                ]
            session.add(trace)
        await session.commit()
        logger.info("Seeded %d demo traces", count)
        return count


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="Seed demo traces into LLM Observatory")
    parser.add_argument("--reset", action="store_true", help="Remove existing demo traces first")
    parser.add_argument("--count", type=int, default=42, help="Number of demo traces to seed")
    args = parser.parse_args()
    asyncio.run(seed_demo_traces(reset=args.reset, count=args.count))


if __name__ == "__main__":
    main()
