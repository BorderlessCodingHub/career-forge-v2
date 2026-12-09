"""One Video Reference pass per forge. A failure is not retried."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "040_video_reference_attempted"
down_revision: Union[str, None] = "039_coding_agent_oauth"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "forge_artifacts",
        sa.Column(
            "video_reference_attempted",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )


def downgrade() -> None:
    op.drop_column("forge_artifacts", "video_reference_attempted")
