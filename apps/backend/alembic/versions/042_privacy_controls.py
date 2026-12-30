"""Private by default, and bound existing public disclosures (LABS01-251).

Do not roll back the application alone. A release before 042 ignores expiry and
reminder consent, so expired links would open again. Downgrade first: it revokes
every share link. Consent and deletion requests stay recorded, and a later
upgrade reuses them.
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "042_privacy_controls"
down_revision = "041_pending_email_adopt"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A previous downgrade keeps these two columns.
    op.execute("""
        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS study_reminders_consent_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS deletion_requested_at TIMESTAMPTZ
    """)
    op.add_column("forge_access_tokens", sa.Column("shared_snapshot", JSONB()))
    op.add_column(
        "forge_access_tokens",
        sa.Column("legacy_share", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    # Freeze the pre-migration disclosure. Never extend a deadline, restore a
    # revoked link, or touch a personal resume link.
    op.execute("""
        UPDATE forge_access_tokens AS link
        SET shared_snapshot = jsonb_build_object(
                'goal_id', artifact.goal_id, 'snapshot', artifact.snapshot
            ),
            legacy_share = TRUE,
            expires_at = COALESCE(link.expires_at, now() + interval '30 days')
        FROM forge_artifacts AS artifact
        WHERE artifact.id = link.artifact_id AND link.role = 'share'
          AND link.revoked_at IS NULL
          AND (link.expires_at IS NULL OR link.expires_at > now())
    """)


def downgrade() -> None:
    # Older versions ignore expiry and would expose a newer Roadmap snapshot.
    op.execute("""
        UPDATE forge_access_tokens SET revoked_at = now()
        WHERE role = 'share' AND revoked_at IS NULL
    """)
    op.drop_column("forge_access_tokens", "legacy_share")
    op.drop_column("forge_access_tokens", "shared_snapshot")
