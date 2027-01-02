"""One place that talks to LLM providers: mock or LiteLLM, with timeout, retries and fallback."""

import asyncio
import json
import logging
import os
import time
from dataclasses import dataclass

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")  # no network call at import

import litellm  # noqa: E402

from app.core.config import Settings  # noqa: E402
from app.schemas.llm import AttemptOut  # noqa: E402

logger = logging.getLogger(__name__)

RETRYABLE = (
    TimeoutError,
    litellm.Timeout,
    litellm.RateLimitError,
    litellm.APIConnectionError,
    litellm.InternalServerError,
    litellm.ServiceUnavailableError,
    litellm.BadGatewayError,
)


@dataclass
class Completion:
    output: str
    input_tokens: int | None
    output_tokens: int | None


class MockProviderError(ConnectionError):
    pass


class MissingCredentialError(Exception):
    pass


def _mock_completion(model: str, messages: list[dict], settings: Settings, judge: bool) -> str:
    if model in settings.mock_fail_list:
        raise MockProviderError(f"Mock failure for {model}")
    if judge:
        return json.dumps(
            {
                "relevance": 4,
                "correctness": 4,
                "completeness": 3,
                "reason": "Mock evaluation: no real model judged this answer.",
            }
        )
    return f"[MOCK {model}] This is a simulated answer to: {messages[-1]['content'][:200]}"


async def _call(
    model: str,
    messages: list[dict],
    settings: Settings,
    judge: bool,
    credentials: dict[str, str] | None = None,
) -> Completion:
    if settings.mock_llm:
        output = _mock_completion(model, messages, settings, judge)
        prompt_length = sum(len(m["content"]) for m in messages)
        return Completion(output, max(1, prompt_length // 4), max(1, len(output) // 4))
    provider = model.split("/", 1)[0]
    api_key = (credentials or {}).get(provider)
    if not api_key:
        # Never call without a key: LiteLLM would use the server's environment variables.
        raise MissingCredentialError(f"No {provider} API key is connected for this user")
    response = await litellm.acompletion(
        model=model,
        messages=messages,
        api_key=api_key,
        timeout=settings.llm_timeout_seconds,
        num_retries=0,  # retries happen here, so that each one is recorded
    )
    usage = getattr(response, "usage", None)
    # A real call always has prompt tokens, so 0 or nothing means usage was not reported.
    prompt_tokens = getattr(usage, "prompt_tokens", None) or None
    completion_tokens = getattr(usage, "completion_tokens", None) if prompt_tokens else None
    return Completion(response.choices[0].message.content or "", prompt_tokens, completion_tokens)


def estimate_cost(model: str, input_tokens: int | None, output_tokens: int | None) -> float | None:
    """Cost in USD, or None when pricing or usage is unknown. Never raises."""
    if input_tokens is None or output_tokens is None:
        return None
    try:
        prompt, completion = litellm.cost_per_token(
            model=model, prompt_tokens=input_tokens, completion_tokens=output_tokens
        )
        return prompt + completion
    except Exception:
        logger.info("No pricing for model %s", model)
        return None


def _safe_error(
    error: BaseException, settings: Settings, credentials: dict[str, str] | None = None
) -> str:
    text = str(error) or type(error).__name__
    keys = list((credentials or {}).values())
    keys += [value for name, value in settings if name.endswith("_api_key")]
    for key in keys:
        if key:
            text = text.replace(key, "[redacted]")
    return f"{type(error).__name__}: {text}"[:1000]


async def run_chain(
    models: list[str],
    messages: list[dict],
    settings: Settings,
    *,
    judge: bool = False,
    credentials: dict[str, str] | None = None,
) -> list[AttemptOut]:
    """Try each model in order. Returns every attempt; the last one is the outcome."""
    attempts: list[AttemptOut] = []
    for model in models:
        for retry in range(settings.llm_max_retries + 1):
            started = time.perf_counter()
            try:
                async with asyncio.timeout(settings.llm_timeout_seconds):
                    result = await _call(model, messages, settings, judge, credentials)
            except Exception as error:
                attempts.append(
                    AttemptOut(
                        seq=len(attempts) + 1,
                        model=model,
                        status="failed",
                        error=_safe_error(error, settings, credentials),
                        latency_ms=round((time.perf_counter() - started) * 1000),
                    )
                )
                if not isinstance(error, (*RETRYABLE, MockProviderError)):
                    break  # retrying will not help: move to the next model
                if retry < settings.llm_max_retries:
                    await asyncio.sleep(settings.llm_retry_backoff_seconds * 2**retry)
                continue
            attempts.append(
                AttemptOut(
                    seq=len(attempts) + 1,
                    model=model,
                    status="success",
                    output=result.output,
                    input_tokens=result.input_tokens,
                    output_tokens=result.output_tokens,
                    cost=estimate_cost(model, result.input_tokens, result.output_tokens),
                    latency_ms=round((time.perf_counter() - started) * 1000),
                )
            )
            return attempts
    return attempts
