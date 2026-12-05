"""coding_agent_connects holds the secret until the opener collects it."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "036_coding_agent_connect_allow"
down_revision: Union[str, None] = "035_coding_agent_connects"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "coding_agent_connects",
        sa.Column("credential_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "coding_agent_connects",
        sa.Column("pending_secret", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("coding_agent_connects", "pending_secret")
    op.drop_column("coding_agent_connects", "credential_id")
