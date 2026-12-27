"""Keep receipt of completed privacy requests across rollback (LABS01-251)."""

from alembic import op

revision = "046_deletion_receipt"
down_revision = "045_discard_private_text"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS deletion_completed_at TIMESTAMPTZ")


def downgrade() -> None:
    """Do not discard receipts. An older app would treat closed accounts as live."""
    connection = op.get_bind()
    if connection.exec_driver_sql(
        "SELECT EXISTS (SELECT 1 FROM users WHERE deletion_completed_at IS NOT NULL)"
    ).scalar():
        raise RuntimeError("Cannot roll back past completed deletion requests")
    op.drop_column("users", "deletion_completed_at")
