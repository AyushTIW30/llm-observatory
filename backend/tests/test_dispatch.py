import uuid

from app.models import Trace
from app.schemas.llm import AttemptOut
from app.services import dispatch
from app.services.traces import build_result


async def test_trace_is_saved_directly_when_queue_is_down(sessions, monkeypatch, demo_user):
    async def queue_down(*_):
        return False

    monkeypatch.setattr(dispatch, "_enqueue", queue_down)
    monkeypatch.setattr(dispatch, "SessionLocal", sessions)
    result = build_result(uuid.uuid4(), [AttemptOut(seq=1, model="m", status="success")], True)
    payload = {
        "kind": "chat",
        "request_id": str(uuid.uuid4()),
        "messages": [],
        "result": result.model_dump(mode="json"),
        "user_id": demo_user.id,
    }
    await dispatch.record_trace(payload)
    await dispatch.record_trace(payload)  # saving twice must be harmless
    async with sessions() as session:
        assert await session.get(Trace, result.trace_id)
