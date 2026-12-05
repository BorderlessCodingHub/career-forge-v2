"""coding_agent_connects records when a visit ends without a grant."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "037_coding_agent_connect_ended"
down_revision: Union[str, None] = "036_coding_agent_connect_allow"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "coding_agent_connects",
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("coding_agent_connects", "ended_at")
