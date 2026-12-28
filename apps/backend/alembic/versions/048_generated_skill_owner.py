"""A generated skill belongs to its Roadmap (ADR-019, LABS01-251).

The shared row kept the text of the last plan that used its id. Each Roadmap
first gets the parts it lacks. Then the shared text goes. That cannot be undone,
and no copy is kept: the copy would hold the private text.
"""

import sqlalchemy as sa

from alembic import op

revision = "048_generated_skill_owner"
down_revision = "047_reminder_schedule"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(sa.text("""
        UPDATE forge_artifacts a SET snapshot = filled.snapshot
        FROM (
            SELECT f.id, jsonb_agg(
                CASE WHEN s.id IS NULL THEN item.node ELSE
                    jsonb_build_object(
                        'prerequisites', s.prerequisites, 'key_concepts', s.key_concepts
                    ) || item.node
                END ORDER BY item.place) AS snapshot
            FROM forge_artifacts f
            CROSS JOIN LATERAL jsonb_array_elements(f.snapshot) WITH ORDINALITY item(node, place)
            LEFT JOIN skill_nodes s
                ON s.id = item.node ->> 'node_id' AND s.track_id = 'ai-generated'
            WHERE jsonb_typeof(f.snapshot) = 'array'
            GROUP BY f.id
        ) filled
        WHERE filled.id = a.id AND filled.snapshot IS DISTINCT FROM a.snapshot
    """))
    # A learner without a Roadmap has the order of her Nodes only in the shared row.
    op.execute(sa.text("""
        UPDATE skill_nodes s SET description = NULL, key_concepts = '[]', outcomes = '[]', rubric = '[]',
            prerequisites = CASE WHEN EXISTS (
                SELECT 1 FROM user_skill_nodes u
                WHERE u.skill_node_id = s.id AND u.artifact_id IS NULL
            ) THEN s.prerequisites ELSE '[]' END
        WHERE s.track_id = 'ai-generated'
    """))


def downgrade() -> None:
    """Nothing to restore. An older image reads each Roadmap from its own copy."""
