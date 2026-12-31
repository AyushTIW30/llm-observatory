import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import Settings, get_settings
from app.core.db import Base, get_session
from app.main import app
from app.services import dispatch, judge, traces


@pytest.fixture
def settings(monkeypatch):
    values = Settings(
        _env_file=None,
        mock_llm=True,
        models="openai/gpt-6.1-terra,anthropic/claude-haiku-5-5,custom/unpriced",
        fallback_models="openai/gpt-6.1-terra,anthropic/claude-haiku-5-5",
        judge_model="openai/gpt-6.1-terra",
        llm_max_retries=1,
        llm_retry_backoff_seconds=0,
    )
    for module in ("app.api.llm", "app.api.traces", "app.api.health"):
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
async def client(settings, sessions, monkeypatch):
    """The API with the queue replaced by running each task straight away."""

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
