import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Message(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1, max_length=50_000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=50)
    model: str | None = None
    evaluate: bool = False


class CompareRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=50)
    models: list[str] = Field(min_length=2, max_length=5)
    evaluate: bool = False


class AttemptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    seq: int
    model: str
    status: Literal["success", "failed"]
    output: str | None = None
    error: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    cost: float | None = None
    latency_ms: int = 0


class EvaluationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    status: Literal["pending", "success", "failed"]
    judge_model: str
    relevance: int | None = None
    correctness: int | None = None
    completeness: int | None = None
    reason: str | None = None
    error: str | None = None
    cost: float | None = None


class LLMResult(BaseModel):
    trace_id: uuid.UUID
    model: str
    status: Literal["success", "failed"]
    output: str | None = None
    error: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    cost: float | None = None
    latency_ms: int = 0
    is_mock: bool = False
    attempts: list[AttemptOut]


class CompareResponse(BaseModel):
    request_id: uuid.UUID
    results: list[LLMResult]


class TraceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    request_id: uuid.UUID
    kind: str
    messages: list[Message]
    output: str | None
    model: str
    status: str
    error: str | None
    input_tokens: int | None
    output_tokens: int | None
    cost: float | None
    latency_ms: int
    is_mock: bool
    is_demo: bool
    created_at: datetime
    attempts: list[AttemptOut]
    evaluations: list[EvaluationOut]


class TraceSummaryOut(BaseModel):
    id: uuid.UUID
    request_id: uuid.UUID
    kind: str
    prompt_preview: str
    model: str
    status: str
    error: str | None
    input_tokens: int | None
    output_tokens: int | None
    cost: float | None
    latency_ms: int
    is_mock: bool
    is_demo: bool
    attempt_count: int
    latest_evaluation: EvaluationOut | None = None
    created_at: datetime


class TraceListOut(BaseModel):
    items: list[TraceSummaryOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class DailyMetricOut(BaseModel):
    date: str
    requests: int
    successful: int
    failed: int
    cost: float


class ModelMetricOut(BaseModel):
    model: str
    requests: int
    successful: int
    failed: int
    success_rate: float
    cost: float | None = None
    p50_latency_ms: float | None = None
    p95_latency_ms: float | None = None


class MetricsOut(BaseModel):
    days: int
    include_demo: bool
    total_requests: int
    successful_requests: int
    failed_requests: int
    demo_requests: int
    total_traces_all_time: int
    success_rate: float | None = None
    total_cost: float | None = None
    p50_latency_ms: float | None = None
    p95_latency_ms: float | None = None
    daily: list[DailyMetricOut]
    by_model: list[ModelMetricOut]
