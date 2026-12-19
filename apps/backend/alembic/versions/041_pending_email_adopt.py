"""Pending Email identity adopt for resume/OTP conflict (LABS01-249)."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "041_pending_email_adopt"
down_revision: Union[str, None] = "040_video_reference_attempted"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "pending_email_adopts",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("external_id", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_pending_email_adopts_token_hash"),
    )
    op.create_index(
        "ix_pending_email_adopts_token_hash",
        "pending_email_adopts",
        ["token_hash"],
        unique=False,
    )
    op.create_index(
        "ix_pending_email_adopts_expires_at",
        "pending_email_adopts",
        ["expires_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_pending_email_adopts_expires_at", table_name="pending_email_adopts")
    op.drop_index("ix_pending_email_adopts_token_hash", table_name="pending_email_adopts")
    op.drop_table("pending_email_adopts")
