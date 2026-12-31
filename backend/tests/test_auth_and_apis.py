import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.core.security import create_access_token
from app.models import Attempt, Trace, User

PRIMARY, BACKUP, UNPRICED = (
    "openai/gpt-6.1-terra",
    "anthropic/claude-haiku-5-5",
    "custom/unpriced",
)
ASK = {"messages": [{"role": "user", "content": "Hello observatory"}]}


async def test_login_and_me(anon_client, demo_user, settings):
    bad = await anon_client.post(
        "/auth/login", json={"email": demo_user.email, "password": "wrong"}
    )
    assert bad.status_code == 401

    ok = await anon_client.post(
        "/auth/login",
        json={"email": demo_user.email, "password": settings.demo_user_password},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == demo_user.email

    me = await anon_client.get(
        "/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}
    )
    assert me.status_code == 200
    assert me.json()["email"] == demo_user.email


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/auth/me", None),
        ("GET", "/models", None),
        ("GET", "/traces", None),
        ("GET", f"/traces/{uuid.uuid4()}", None),
        ("POST", f"/traces/{uuid.uuid4()}/evaluate", None),
        ("GET", "/metrics", None),
        ("GET", "/settings/api-keys", None),
        ("POST", "/settings/api-keys", {"name": "ci"}),
        ("DELETE", f"/settings/api-keys/{uuid.uuid4()}", None),
        ("GET", "/settings/fallback", None),
        ("PUT", "/settings/fallback", {"fallback_order": [PRIMARY]}),
        ("POST", "/chat", ASK),
        ("POST", "/compare", {**ASK, "models": [PRIMARY, BACKUP]}),
    ],
)
async def test_endpoints_require_auth(anon_client, method, path, body):
    response = await anon_client.request(method, path, json=body)
    assert response.status_code == 401


async def test_api_key_lifecycle_and_scope(anon_client, auth_headers):
    created = await anon_client.post(
        "/settings/api-keys", json={"name": "prod-service"}, headers=auth_headers
    )
    assert created.status_code == 201
    key_data = created.json()
    raw_key = key_data["key"]
    assert raw_key.startswith("obs_")
    assert key_data["key_prefix"] == raw_key[:12]

    # List never returns raw key
    listed = (await anon_client.get("/settings/api-keys", headers=auth_headers)).json()
    assert len(listed) == 1
    assert "key" not in listed[0]
    assert listed[0]["revoked_at"] is None

    # API key works for /chat and /compare (via X-API-Key or Bearer)
    chat_res = await anon_client.post("/chat", json=ASK, headers={"X-API-Key": raw_key})
    assert chat_res.status_code == 200
    cmp_res = await anon_client.post(
        "/compare",
        json={**ASK, "models": [PRIMARY, BACKUP]},
        headers={"Authorization": f"Bearer {raw_key}"},
    )
    assert cmp_res.status_code == 200

    # API key is NOT allowed on dashboard/settings endpoints
    for path in ("/traces", "/metrics", "/models", "/settings/api-keys", "/settings/fallback"):
        denied = await anon_client.get(path, headers={"X-API-Key": raw_key})
        assert denied.status_code == 401
        denied_bearer = await anon_client.get(
            path, headers={"Authorization": f"Bearer {raw_key}"}
        )
        assert denied_bearer.status_code == 401

    # Revoke blocks future calls
    revoked = await anon_client.delete(
        f"/settings/api-keys/{key_data['id']}", headers=auth_headers
    )
    assert revoked.status_code == 200
    assert revoked.json()["revoked_at"] is not None

    blocked = await anon_client.post("/chat", json=ASK, headers={"X-API-Key": raw_key})
    assert blocked.status_code == 401


async def test_rate_limit_returns_429(client, settings):
    settings.rate_limit_per_minute = 2
    assert (await client.post("/chat", json=ASK)).status_code == 200
    assert (await client.post("/chat", json=ASK)).status_code == 200
    limited = await client.post("/chat", json=ASK)
    assert limited.status_code == 429
    assert limited.headers["X-RateLimit-Remaining"] == "0"
    assert int(limited.headers["Retry-After"]) >= 1


async def test_fallback_order_persisted_and_used_by_chat(client, settings):
    initial = (await client.get("/settings/fallback")).json()
    assert initial["fallback_order"] == [PRIMARY, BACKUP]
    assert initial["providers"][0]["configured"] is False

    # Reject duplicate or unknown models
    assert (
        await client.put("/settings/fallback", json={"fallback_order": [PRIMARY, PRIMARY]})
    ).status_code == 422
    assert (
        await client.put("/settings/fallback", json={"fallback_order": ["nope/model"]})
    ).status_code == 422

    updated = await client.put(
        "/settings/fallback", json={"fallback_order": [BACKUP, UNPRICED, PRIMARY]}
    )
    assert updated.status_code == 200
    assert updated.json()["fallback_order"] == [BACKUP, UNPRICED, PRIMARY]

    # /models reflects saved order
    assert (await client.get("/models")).json()["fallback_order"] == [BACKUP, UNPRICED, PRIMARY]

    # /chat uses saved primary first, then falls back through saved order
    first = (await client.post("/chat", json=ASK)).json()
    assert first["model"] == BACKUP

    settings.mock_fail_models = BACKUP
    second = (await client.post("/chat", json=ASK)).json()
    assert second["model"] == UNPRICED
    assert [a["model"] for a in second["attempts"]][-1] == UNPRICED


async def test_traces_list_filters_and_pagination(client, sessions, demo_user):
    now = datetime.now(UTC)
    async with sessions() as session:
        for i in range(5):
            trace = Trace(
                id=uuid.uuid4(),
                user_id=demo_user.id,
                request_id=uuid.uuid4(),
                kind="compare" if i == 4 else "chat",
                messages=[
                    {
                        "role": "user",
                        "content": f"Prompt {i} alpha" if i < 2 else f"Prompt {i} beta",
                    }
                ],
                output="answer" if i != 3 else None,
                model=PRIMARY if i % 2 == 0 else BACKUP,
                status="failed" if i == 3 else "success",
                error="boom" if i == 3 else None,
                input_tokens=10,
                output_tokens=20 if i != 3 else 0,
                cost=0.01 * (i + 1) if i != 3 else None,
                latency_ms=100 * (i + 1),
                is_mock=True,
                is_demo=(i == 0),
                created_at=now - timedelta(minutes=i),
                attempts=[
                    Attempt(
                        seq=1,
                        model=PRIMARY if i % 2 == 0 else BACKUP,
                        status="failed" if i == 3 else "success",
                        latency_ms=100 * (i + 1),
                    )
                ],
            )
            session.add(trace)
        await session.commit()

    page1 = (await client.get("/traces?page=1&page_size=2")).json()
    assert page1["total"] == 5
    assert page1["total_pages"] == 3
    assert len(page1["items"]) == 2

    failed = (await client.get("/traces?status=failed")).json()
    assert failed["total"] == 1
    assert failed["items"][0]["status"] == "failed"

    demo = (await client.get("/traces?is_demo=true")).json()
    assert demo["total"] == 1
    assert demo["items"][0]["is_demo"] is True

    searched = (await client.get("/traces?q=alpha")).json()
    assert searched["total"] == 2

    by_model = (await client.get(f"/traces?model={BACKUP}")).json()
    assert by_model["total"] == 2

    by_kind = (await client.get("/traces?kind=compare")).json()
    assert by_kind["total"] == 1


async def test_metrics_aggregation(client, sessions, demo_user):
    now = datetime.now(UTC)
    latencies = [100, 200, 300, 400, 1000]
    async with sessions() as session:
        for i, lat in enumerate(latencies):
            is_ok = i != 4
            session.add(
                Trace(
                    id=uuid.uuid4(),
                    user_id=demo_user.id,
                    request_id=uuid.uuid4(),
                    kind="chat",
                    messages=[{"role": "user", "content": f"m{i}"}],
                    output="ok" if is_ok else None,
                    model=PRIMARY if i < 3 else BACKUP,
                    status="success" if is_ok else "failed",
                    input_tokens=10,
                    output_tokens=10 if is_ok else 0,
                    cost=0.02 if is_ok else None,
                    latency_ms=lat,
                    is_mock=True,
                    is_demo=(i == 0),
                    created_at=now - timedelta(days=i % 2),
                )
            )
        await session.commit()

    body = (await client.get("/metrics?days=7")).json()
    assert body["total_requests"] == 5
    assert body["successful_requests"] == 4
    assert body["failed_requests"] == 1
    assert body["demo_requests"] == 1
    assert body["success_rate"] == 80.0
    assert body["total_cost"] == pytest.approx(0.08)
    assert body["p50_latency_ms"] == 300.0
    assert body["p95_latency_ms"] == 880.0
    assert len(body["daily"]) == 7
    assert {m["model"] for m in body["by_model"]} == {PRIMARY, BACKUP}

    no_demo = (await client.get("/metrics?days=7&include_demo=false")).json()
    assert no_demo["total_requests"] == 4
    assert no_demo["demo_requests"] == 0


async def test_inactive_user_jwt_is_rejected(anon_client, sessions, demo_user, settings):
    async with sessions() as session:
        demo_user.status = "suspended"
        session.add(demo_user)
        await session.commit()
    token = create_access_token(demo_user.id, demo_user.email, settings)
    response = await anon_client.get(
        "/auth/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 401


async def test_inactive_user_api_key_is_rejected(anon_client, sessions, auth_headers, demo_user):
    created = await anon_client.post(
        "/settings/api-keys", json={"name": "inactive"}, headers=auth_headers
    )
    assert created.status_code == 201
    raw_key = created.json()["key"]
    async with sessions() as session:
        demo_user.status = "suspended"
        session.add(demo_user)
        await session.commit()
    response = await anon_client.post("/chat", json=ASK, headers={"X-API-Key": raw_key})
    assert response.status_code == 401


async def test_trace_list_is_isolated_by_user(client, sessions, demo_user):
    async with sessions() as session:
        other = User(email="other@example.com", password_hash="unused")
        session.add(other)
        await session.flush()
        session.add(
            Trace(
                id=uuid.uuid4(),
                user_id=other.id,
                request_id=uuid.uuid4(),
                kind="chat",
                messages=[{"role": "user", "content": "private"}],
                output="private",
                model=PRIMARY,
                status="success",
                input_tokens=1,
                output_tokens=1,
                latency_ms=1,
                is_mock=True,
                is_demo=False,
            )
        )
        await session.commit()
    response = await client.get("/traces")
    assert response.status_code == 200
    assert all(item["prompt_preview"] != "private" for item in response.json()["items"])
