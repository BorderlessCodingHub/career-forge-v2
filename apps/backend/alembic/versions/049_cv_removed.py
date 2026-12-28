"""Tell a removed résumé from one with no known word (LABS01-251)."""

import sqlalchemy as sa

from alembic import op

revision = "049_cv_removed"
down_revision = "048_generated_skill_owner"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "diagnosis_sessions",
        sa.Column("cv_removed", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("diagnosis_sessions", "cv_removed")
