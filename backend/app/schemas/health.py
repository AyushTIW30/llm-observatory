from typing import Literal

from pydantic import BaseModel


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    mock_llm: bool


class Readiness(BaseModel):
    status: Literal["ok", "unavailable"]
    database: bool
    redis: bool
