import pytest
from httpx import ASGITransport, AsyncClient

from app.api import health
from app.main import app


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


async def test_health(client):
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "mock_llm": True}


@pytest.mark.parametrize(("database", "redis", "code"), [(True, True, 200), (False, True, 503)])
async def test_ready(client, monkeypatch, database, redis, code):
    async def fake_database():
        return database

    async def fake_redis():
        return redis

    monkeypatch.setattr(health, "check_database", fake_database)
    monkeypatch.setattr(health, "check_redis", fake_redis)
    response = await client.get("/health/ready")
    assert response.status_code == code
    assert response.json()["database"] is database
