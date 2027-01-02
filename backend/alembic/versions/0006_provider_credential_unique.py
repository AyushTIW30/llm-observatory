from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    op.create_unique_constraint(
        "uq_provider_credentials_user_provider", "provider_credentials", ["user_id", "provider"]
    )


def downgrade():
    op.drop_constraint(
        "uq_provider_credentials_user_provider", "provider_credentials", type_="unique"
    )
