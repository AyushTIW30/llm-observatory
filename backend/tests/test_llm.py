import litellm
import pytest

from app.services import gateway

PRIMARY, BACKUP = "openai/gpt-6.1-terra", "anthropic/claude-haiku-5-5"
ASK = {"messages": [{"role": "user", "content": "What is a circuit breaker?"}]}


async def test_chat_saves_trace(client):
    body = (await client.post("/chat", json=ASK)).json()
    assert body["status"] == "success" and body["model"] == PRIMARY and body["is_mock"]
    assert body["cost"] > 0
    trace = (await client.get(f"/traces/{body['trace_id']}")).json()
    assert trace["output"] == body["output"]
    assert trace["messages"] == ASK["messages"]
    assert len(trace["attempts"]) == 1


async def test_retries_then_falls_back(client, settings):
    settings.mock_fail_models = PRIMARY
    body = (await client.post("/chat", json=ASK)).json()
    assert body["status"] == "success" and body["model"] == BACKUP
    assert [a["status"] for a in body["attempts"]] == ["failed", "failed", "success"]


async def test_every_model_failing_is_recorded(client, settings):
    settings.mock_fail_models = f"{PRIMARY},{BACKUP}"
    body = (await client.post("/chat", json=ASK)).json()
    assert body["status"] == "failed" and body["output"] is None and body["cost"] is None
    trace = (await client.get(f"/traces/{body['trace_id']}")).json()
    assert len(trace["attempts"]) == 4 and "Mock failure" in trace["error"]


async def test_missing_pricing_is_not_a_failure(client):
    body = (await client.post("/chat", json={**ASK, "model": "custom/unpriced"})).json()
    assert body["status"] == "success" and body["cost"] is None


async def test_compare_isolates_failures(client, settings):
    settings.mock_fail_models = BACKUP
    response = await client.post("/compare", json={**ASK, "models": [PRIMARY, BACKUP]})
    assert response.status_code == 200
    assert [r["status"] for r in response.json()["results"]] == ["success", "failed"]


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/chat", {**ASK, "model": "nope/model"}),
        ("/chat", {"messages": []}),
        ("/compare", {**ASK, "models": [PRIMARY]}),
        ("/compare", {**ASK, "models": [PRIMARY, PRIMARY]}),
    ],
)
async def test_bad_requests(client, path, body):
    assert (await client.post(path, json=body)).status_code == 422


async def test_judge(client):
    body = (await client.post("/chat", json={**ASK, "evaluate": True})).json()
    [evaluation] = (await client.get(f"/traces/{body['trace_id']}")).json()["evaluations"]
    assert evaluation["status"] == "success" and evaluation["relevance"] == 4


@pytest.mark.parametrize(
    "reply",
    ["not json", '{"relevance": 9, "correctness": 4, "completeness": 4, "reason": "x"}'],
)
async def test_judge_rejects_invalid_reply(client, monkeypatch, reply):
    body = (await client.post("/chat", json=ASK)).json()
    monkeypatch.setattr(gateway, "_mock_completion", lambda *_: reply)
    assert (await client.post(f"/traces/{body['trace_id']}/evaluate")).status_code == 202
    [evaluation] = (await client.get(f"/traces/{body['trace_id']}")).json()["evaluations"]
    assert evaluation["status"] == "failed" and evaluation["relevance"] is None


async def test_real_mode_timeout_auth_error_and_redaction(settings, monkeypatch):
    settings.mock_llm = False
    settings.openai_api_key = "secret-key-value"
    settings.llm_timeout_seconds = 0.05

    async def fake(model, **kwargs):
        if model == PRIMARY:
            raise litellm.AuthenticationError(
                f"bad key {kwargs['api_key']}", llm_provider="openai", model=model
            )
        await gateway.asyncio.sleep(1)

    monkeypatch.setattr(litellm, "acompletion", fake)
    credentials = {"openai": "secret-key-value", "anthropic": "other-key-value"}
    attempts = await gateway.run_chain(
        [PRIMARY, BACKUP], ASK["messages"], settings, credentials=credentials
    )
    # authentication errors are not retried; timeouts are
    assert [a.model for a in attempts] == [PRIMARY, BACKUP, BACKUP]
    assert "secret-key-value" not in attempts[0].error
    assert attempts[1].error.startswith("TimeoutError")


async def test_compare_reads_credentials_once(client, monkeypatch):
    calls = []

    async def fake_credentials(session, user_id):
        calls.append(user_id)
        return {}

    monkeypatch.setattr("app.api.llm.get_credentials", fake_credentials)
    response = await client.post("/compare", json={**ASK, "models": [PRIMARY, BACKUP]})
    assert response.status_code == 200
    assert len(calls) == 1


async def test_judge_uses_trace_owners_key(client, monkeypatch, demo_user):
    owners, used = [], []
    original = gateway.run_chain

    async def fake_credentials(session, user_id):
        owners.append(user_id)
        return {"openai": "owner-key"}

    async def spy(*args, **kwargs):
        used.append(kwargs.get("credentials"))
        return await original(*args, **kwargs)

    monkeypatch.setattr("app.services.judge.get_credentials", fake_credentials)
    monkeypatch.setattr("app.services.judge.run_chain", spy)
    response = await client.post("/chat", json={**ASK, "evaluate": True})
    assert response.status_code == 200
    assert owners == [demo_user.id]
    assert used == [{"openai": "owner-key"}]


async def test_no_user_key_means_no_provider_call(settings, monkeypatch):
    settings.mock_llm = False
    monkeypatch.setenv("OPENAI_API_KEY", "server-key-must-not-be-used")
    calls = []

    async def fake(**kwargs):
        calls.append(kwargs)

    monkeypatch.setattr(litellm, "acompletion", fake)
    [attempt] = await gateway.run_chain([PRIMARY], ASK["messages"], settings, credentials={})
    assert calls == []
    assert attempt.status == "failed" and "No openai API key" in attempt.error



async def test_user_key_is_redacted_from_errors(settings, monkeypatch):
    settings.mock_llm = False

    async def leak(**kwargs):
        raise ValueError(f"bad key {kwargs['api_key']}")

    monkeypatch.setattr(litellm, "acompletion", leak)
    credentials = {"openai": "user-secret-key-value"}
    [attempt] = await gateway.run_chain(
        [PRIMARY], ASK["messages"], settings, credentials=credentials
    )
    assert "user-secret-key-value" not in attempt.error
    assert "[redacted]" in attempt.error



async def test_missing_usage_is_unavailable_not_zero(client, settings, monkeypatch):
    async def fake(model, messages, settings, judge, credentials=None):
        return gateway.Completion("answer", None, None)

    monkeypatch.setattr(gateway, "_call", fake)
    body = (await client.post("/chat", json=ASK)).json()
    assert body["input_tokens"] is None and body["output_tokens"] is None
    assert body["cost"] is None
    trace = (await client.get(f"/traces/{body['trace_id']}")).json()
    assert trace["input_tokens"] is None and trace["attempts"][0]["output_tokens"] is None