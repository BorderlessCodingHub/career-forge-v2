"""When a study reminder may be sent (LABS01-251). Empty keeps any day, any time."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "047_reminder_schedule"
down_revision = "046_deletion_receipt"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users", sa.Column("reminder_days", postgresql.ARRAY(sa.SmallInteger()), nullable=True)
    )
    op.add_column("users", sa.Column("reminder_time", sa.Time(), nullable=True))
    op.add_column("users", sa.Column("reminder_timezone", sa.String(64), nullable=True))


def downgrade() -> None:
    for name in ("reminder_timezone", "reminder_time", "reminder_days"):
        op.drop_column("users", name)
