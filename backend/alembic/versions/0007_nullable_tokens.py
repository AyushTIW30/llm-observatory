"""allow unknown token counts"""

import sqlalchemy as sa

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

COLUMNS = [
    (table, column)
    for table in ("traces", "attempts")
    for column in ("input_tokens", "output_tokens")
]


def upgrade() -> None:
    for table, column in COLUMNS:
        op.alter_column(table, column, existing_type=sa.Integer(), nullable=True)


def downgrade() -> None:
    for table, column in COLUMNS:
        op.execute(f"UPDATE {table} SET {column} = 0 WHERE {column} IS NULL")
        op.alter_column(table, column, existing_type=sa.Integer(), nullable=False)
