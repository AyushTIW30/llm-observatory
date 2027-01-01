import base64
import os

import httpx
import pytest

from app.core.config import get_settings
from app.services import provider_check
from app.services.credentials import mask_key

KEY = "user-secret-key-value"


@pytest.fixture
def encryption_key(monkeypatch):
    value = base64.urlsafe_b64encode(os.urandom(32)).decode()
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", value)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def answer(monkeypatch, status, body=""):
    async def fake_get(url, headers):
        return httpx.Response(status, text=body)

    monkeypatch.setattr(provider_check, "_get", fake_get)


@pytest.mark.parametrize("provider", list(provider_check.CHECKS))
async def test_accepted_and_rejected(monkeypatch, provider):
    answer(monkeypatch, 200)
    assert (await provider_check.check_key(provider, KEY))[0] is True
    answer(monkeypatch, 401)
    assert (await provider_check.check_key(provider, KEY))[0] is False


async def test_gemini_bad_key_and_unclear_answers(monkeypatch):
    answer(monkeypatch, 400, '{"reason": "API_KEY_INVALID"}')
    assert (await provider_check.check_key("gemini", KEY))[0] is False
    answer(monkeypatch, 429)
    assert (await provider_check.check_key("openai", KEY))[0] is None


async def test_endpoint_updates_status(client, encryption_key, monkeypatch):
    body = {"provider": "openai", "api_key": KEY}
    assert (await client.put("/settings/providers/openai", json=body)).status_code == 200

    async def status():
        return (await client.get("/settings/providers")).json()[0]["status"]

    for code, connected, saved in ((401, False, "invalid"), (503, None, "invalid"),
                                   (200, True, "active")):
        answer(monkeypatch, code, f"echo {KEY}")
        response = await client.post("/settings/providers/openai/test")
        assert response.json()["connected"] is connected
        assert KEY not in response.text
        assert await status() == saved

def test_mask_key():
    assert mask_key("abcd1234") == "********"
    assert mask_key("x" * 15) == "********"
    assert mask_key("sk-a-0123456789-wxyz") == "sk-a********wxyz"


async def test_unreadable_key_does_not_break_requests(client, encryption_key, monkeypatch):
    body = {"provider": "openai", "api_key": KEY}
    assert (await client.put("/settings/providers/openai", json=body)).status_code == 200
    # Change the encryption key, so the saved credential can no longer be read.
    new_key = base64.urlsafe_b64encode(os.urandom(32)).decode()
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", new_key)
    get_settings.cache_clear()

    response = await client.get("/settings/providers")
    assert response.status_code == 200
    assert response.json()[0]["status"] == "unreadable"
    chat = {"messages": [{"role": "user", "content": "hi"}]}
    assert (await client.post("/chat", json=chat)).status_code == 200


@pytest.mark.parametrize("body", [{"api_key": KEY}, {"provider": "openai", "api_key": "zq9-x"}])
async def test_validation_errors_do_not_repeat_input(client, body):
    response = await client.put("/settings/providers/openai", json=body)
    assert response.status_code == 422
    assert body["api_key"] not in response.text
    assert response.json()["detail"][0]["msg"]