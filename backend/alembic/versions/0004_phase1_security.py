import sqlalchemy as sa

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column(
        "users",
        sa.Column("status", sa.String(16), nullable=False, server_default="active"),
    )
    op.add_column(
        "users",
        sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column("users", sa.Column("verification_token_hash", sa.String(64)))
    op.add_column("users", sa.Column("reset_token_hash", sa.String(64)))
    op.add_column("users", sa.Column("reset_token_expires_at", sa.DateTime(timezone=True)))
    op.add_column("traces", sa.Column("user_id", sa.Integer(), nullable=True))
    op.create_index("ix_traces_user_id", "traces", ["user_id"])
    op.create_foreign_key(
        "fk_traces_user_id",
        "traces",
        "users",
        ["user_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_table(
        "provider_credentials",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(64), nullable=False),
        sa.Column("encrypted_key", sa.String(1024), nullable=False),
        sa.Column("nonce", sa.String(64), nullable=False),
        sa.Column("key_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(16), nullable=False, server_default="active"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_provider_credentials_user_id", "provider_credentials", ["user_id"])

def downgrade():
    op.drop_table("provider_credentials")
    op.drop_constraint("fk_traces_user_id", "traces", type_="foreignkey")
    op.drop_index("ix_traces_user_id", table_name="traces")
    op.drop_column("traces", "user_id")
    for column in (
        "reset_token_expires_at",
        "reset_token_hash",
        "verification_token_hash",
        "email_verified",
        "status",
    ):
        op.drop_column("users", column)
