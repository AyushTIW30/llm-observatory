"""Asks a provider whether an API key is accepted. Uses free read-only endpoints."""

import httpx

TIMEOUT_SECONDS = 10


def _bearer(key: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {key}"}


CHECKS = {
    "openai": ("https://api.openai.com/v1/models", _bearer),
    "anthropic": (
        "https://api.anthropic.com/v1/models",
        lambda key: {"x-api-key": key, "anthropic-version": "2023-06-01"},
    ),
    "gemini": (
        "https://generativelanguage.googleapis.com/v1beta/models",
        lambda key: {"x-goog-api-key": key},
    ),
    "groq": ("https://api.groq.com/openai/v1/models", _bearer),
    # OpenRouter's model list is public, so it cannot be used to check a key.
    "openrouter": ("https://openrouter.ai/api/v1/key", _bearer),
}


async def _get(url: str, headers: dict[str, str]) -> httpx.Response:
    async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS) as client:
        return await client.get(url, headers=headers)


async def check_key(provider: str, api_key: str) -> tuple[bool | None, str]:
    """True: accepted. False: rejected. None: could not tell.

    Provider responses and exceptions are never returned or logged: they can contain the key.
    """
    url, headers = CHECKS[provider]
    try:
        response = await _get(url, headers(api_key))
    except UnicodeEncodeError:
        return False, "The key contains characters that are not allowed"
    except httpx.HTTPError:
        return None, "Could not reach the provider"
    if response.status_code == 200:
        return True, "Key accepted"
    # Gemini answers 400, not 401, for a wrong key.
    if response.status_code == 401 or (
        provider == "gemini" and "API_KEY_INVALID" in response.text
    ):
        return False, "The provider rejected this key"
    return None, f"Could not verify the key (provider returned HTTP {response.status_code})"