import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import Settings, get_settings
from app.core.db import Base, get_session
from app.core.security import create_access_token
from app.main import app
from app.services import dispatch, judge, rate_limit, traces
from app.services.auth import ensure_demo_user


@pytest.fixture
def settings(monkeypatch):
    values = Settings(
        _env_file=None,
        mock_llm=True,
        jwt_secret="test-secret-key-at-least-32-characters-long",
        demo_user_email="demo@observatory.local",
        demo_user_password="test-demo-password",
        rate_limit_per_minute=60,
        auth_rate_limit_per_minute=20,
        models="openai/gpt-6.1-terra,anthropic/claude-haiku-5-5,custom/unpriced",
        fallback_models="openai/gpt-6.1-terra,anthropic/claude-haiku-5-5",
        judge_model="openai/gpt-6.1-terra",
        llm_max_retries=1,
        llm_retry_backoff_seconds=0,
    )
    for module in (
        "app.api.llm",
        "app.api.traces",
        "app.api.health",
        "app.api.auth",
        "app.api.settings",
        "app.api.deps",
    ):
        monkeypatch.setattr(f"{module}.get_settings", lambda: values)
    get_settings.cache_clear()
    return values


@pytest.fixture
async def sessions(tmp_path):
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/test.db")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


@pytest.fixture
def rate_limiter(monkeypatch):
    """In-memory replacement for Redis rate limiting."""
    counts: dict[tuple[str, str], int] = {}

    async def fake_check(scope: str, identifier: str, limit: int, _settings: Settings):
        if limit <= 0:
            return True, 0, 0
        key = (scope, identifier)
        counts[key] = counts.get(key, 0) + 1
        allowed = counts[key] <= limit
        return allowed, max(0, limit - counts[key]), 60

    monkeypatch.setattr(rate_limit, "check_rate_limit", fake_check)
    return counts


@pytest.fixture
async def demo_user(sessions, settings):
    async with sessions() as session:
        return await ensure_demo_user(session, settings)


@pytest.fixture
def auth_headers(demo_user, settings):
    token = create_access_token(demo_user.id, demo_user.email, settings)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
async def anon_client(settings, sessions, rate_limiter, monkeypatch):
    """Unauthenticated API client with the queue replaced by inline execution."""

    async def record_trace(payload):
        async with sessions() as session:
            await traces.save_trace(session, payload)
        if evaluation := payload.get("evaluation"):
            await queue_evaluation(evaluation["id"])

    async def queue_evaluation(evaluation_id):
        async with sessions() as session:
            await judge.evaluate(session, judge.uuid.UUID(evaluation_id), settings)
        return True

    async def session_override():
        async with sessions() as session:
            yield session

    monkeypatch.setattr("app.api.llm.record_trace", record_trace)
    monkeypatch.setattr("app.api.traces.queue_evaluation", queue_evaluation)
    app.dependency_overrides[get_session] = session_override
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
    assert dispatch  # imported so that a broken queue module fails the tests


@pytest.fixture
async def client(anon_client, auth_headers):
    """Authenticated API client using the demo user's JWT."""
    anon_client.headers.update(auth_headers)
    yield anon_client
