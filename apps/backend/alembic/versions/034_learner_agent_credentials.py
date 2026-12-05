"""learner_agent_credentials — LABS01-234 named secrets for the Coding agent."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "034_learner_agent_credentials"
down_revision: Union[str, None] = "033_borderless_refresh_token"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "learner_agent_credentials",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("secret_hash", sa.String(length=64), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.UniqueConstraint("secret_hash"),
    )
    op.create_index(
        "ix_learner_agent_credentials_user_id",
        "learner_agent_credentials",
        ["user_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_learner_agent_credentials_user_id",
        table_name="learner_agent_credentials",
    )
    op.drop_table("learner_agent_credentials")
