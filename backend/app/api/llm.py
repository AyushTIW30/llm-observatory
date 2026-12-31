import asyncio
import uuid

from fastapi import APIRouter, HTTPException

from app.core.config import Settings, get_settings
from app.schemas.llm import ChatRequest, CompareRequest, CompareResponse, LLMResult, Message
from app.services.dispatch import record_trace
from app.services.gateway import run_chain
from app.services.traces import build_result

router = APIRouter(tags=["llm"])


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
) -> LLMResult:
    plain = [m.model_dump() for m in messages]
    attempts = await run_chain(chain, plain, settings)
    result = build_result(uuid.uuid4(), attempts, settings.mock_llm)
    payload = {
        "kind": kind,
        "request_id": str(request_id),
        "messages": plain,
        "result": result.model_dump(mode="json"),
    }
    if evaluate and result.status == "success" and settings.judge_model:
        payload["evaluation"] = {"id": str(uuid.uuid4()), "judge_model": settings.judge_model}
    await record_trace(payload)
    return result


@router.get("/models")
async def models() -> dict:
    settings = get_settings()
    return {
        "models": settings.model_list,
        "fallback_order": settings.fallback_list,
        "mock_llm": settings.mock_llm,
    }


@router.post("/chat", response_model=LLMResult)
async def chat(body: ChatRequest) -> LLMResult:
    settings = get_settings()
    first = body.model or next(iter(settings.fallback_list or settings.model_list), None)
    _check_models([first] if first else [], settings)
    chain = list(dict.fromkeys([first, *settings.fallback_list]))
    return await _run("chat", uuid.uuid4(), chain, body.messages, body.evaluate, settings)


@router.post("/compare", response_model=CompareResponse)
async def compare(body: CompareRequest) -> CompareResponse:
    settings = get_settings()
    if len(set(body.models)) != len(body.models):
        raise HTTPException(422, "Each model can only be listed once")
    _check_models(body.models, settings)
    request_id = uuid.uuid4()
    results = await asyncio.gather(
        *(
            _run("compare", request_id, [model], body.messages, body.evaluate, settings)
            for model in body.models
        )
    )
    return CompareResponse(request_id=request_id, results=results)
