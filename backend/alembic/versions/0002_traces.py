"""create traces, attempts and evaluations"""

import sqlalchemy as sa

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def _created_at() -> sa.Column:
    return sa.Column(
        "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
    )


def _trace_id() -> sa.Column:
    return sa.Column(
        "trace_id", sa.Uuid(), sa.ForeignKey("traces.id", ondelete="CASCADE"), nullable=False
    )


def _usage() -> list[sa.Column]:
    return [
        sa.Column("input_tokens", sa.Integer(), nullable=False),
        sa.Column("output_tokens", sa.Integer(), nullable=False),
        sa.Column("cost", sa.Float()),
        sa.Column("latency_ms", sa.Integer(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "traces",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("request_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("messages", sa.JSON(), nullable=False),
        sa.Column("output", sa.Text()),
        sa.Column("model", sa.String(200), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("error", sa.Text()),
        *_usage(),
        sa.Column("is_mock", sa.Boolean(), nullable=False),
        sa.Column("is_demo", sa.Boolean(), nullable=False),
        _created_at(),
    )
    for column in ("request_id", "model", "status", "created_at"):
        op.create_index(f"ix_traces_{column}", "traces", [column])
    op.create_table(
        "attempts",
        sa.Column("id", sa.Integer(), primary_key=True),
        _trace_id(),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("model", sa.String(200), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("output", sa.Text()),
        sa.Column("error", sa.Text()),
        *_usage(),
        sa.UniqueConstraint("trace_id", "seq"),
    )
    op.create_index("ix_attempts_trace_id", "attempts", ["trace_id"])
    op.create_table(
        "evaluations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _trace_id(),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("judge_model", sa.String(200), nullable=False),
        sa.Column("relevance", sa.Integer()),
        sa.Column("correctness", sa.Integer()),
        sa.Column("completeness", sa.Integer()),
        sa.Column("reason", sa.Text()),
        sa.Column("error", sa.Text()),
        sa.Column("cost", sa.Float()),
        _created_at(),
    )
    op.create_index("ix_evaluations_trace_id", "evaluations", ["trace_id"])


def downgrade() -> None:
    for table in ("evaluations", "attempts", "traces"):
        op.drop_table(table)
