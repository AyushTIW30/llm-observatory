import asyncio
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Caller, enforce_caller_rate_limit, require_user
from app.core.config import Settings, get_settings
from app.core.db import get_session
from app.models import User
from app.schemas.llm import ChatRequest, CompareRequest, CompareResponse, LLMResult, Message
from app.services.credentials import get_credentials
from app.services.dispatch import record_trace
from app.services.gateway import run_chain
from app.services.settings import get_fallback_order
from app.services.traces import build_result

router = APIRouter(tags=["llm"])
Session = Annotated[AsyncSession, Depends(get_session)]
CurrentUser = Annotated[User, Depends(require_user)]
RateLimitedCaller = Annotated[Caller, Depends(enforce_caller_rate_limit)]


def _check_models(models: list[str], settings: Settings) -> None:
    if not settings.model_list:
        raise HTTPException(503, "No models configured. Set MODELS in .env.")
    if unknown := [m for m in models if m not in settings.model_list]:
        raise HTTPException(422, f"Unknown model: {', '.join(unknown)}")


async def _run(
    kind: str,
    request_id: uuid.UUID,
    chain: list[str],
    messages: list[Message],
    evaluate: bool,
    settings: Settings,
    user_id: int,
    credentials: dict[str, str],
) -> LLMResult:
    plain = [m.model_dump() for m in messages]
    attempts = await run_chain(chain, plain, settings, credentials=credentials)
    result = build_result(uuid.uuid4(), attempts, settings.mock_llm)
    payload = {
        "kind": kind,
        "request_id": str(request_id),
        "messages": plain,
        "result": result.model_dump(mode="json"),
        "user_id": user_id,
    }
    if evaluate and result.status == "success" and settings.judge_model:
        payload["evaluation"] = {"id": str(uuid.uuid4()), "judge_model": settings.judge_model}
    await record_trace(payload)
    return result


@router.get("/models")
async def models(session: Session, user: CurrentUser) -> dict:
    settings = get_settings()
    fallback_order, _ = await get_fallback_order(session, settings, user.id)
    return {
        "models": settings.model_list,
        "fallback_order": fallback_order,
        "judge_model": settings.judge_model,
        "mock_llm": settings.mock_llm,
    }


@router.post("/chat", response_model=LLMResult)
async def chat(body: ChatRequest, session: Session, caller: RateLimitedCaller) -> LLMResult:
    settings = get_settings()
    fallback_order, _ = await get_fallback_order(session, settings, caller.user_id)
    first = body.model or next(iter(fallback_order or settings.model_list), None)
    _check_models([first] if first else [], settings)
    chain = list(dict.fromkeys([first, *fallback_order]))
    credentials = await get_credentials(session, caller.user_id)
    return await _run(
        "chat",
        uuid.uuid4(),
        chain,
        body.messages,
        body.evaluate,
        settings,
        caller.user_id,
        credentials,
    )


@router.post("/compare", response_model=CompareResponse)
async def compare(
    body: CompareRequest, session: Session, caller: RateLimitedCaller
) -> CompareResponse:
    settings = get_settings()
    if len(set(body.models)) != len(body.models):
        raise HTTPException(422, "Each model can only be listed once")
    _check_models(body.models, settings)
    request_id = uuid.uuid4()
    # Read once, before the parallel calls: one session cannot run concurrent queries.
    credentials = await get_credentials(session, caller.user_id)
    results = await asyncio.gather(
        *(
            _run(
                "compare",
                request_id,
                [model],
                body.messages,
                body.evaluate,
                settings,
                caller.user_id,
                credentials,
            )
            for model in body.models
        )
    )
    return CompareResponse(request_id=request_id, results=results)
