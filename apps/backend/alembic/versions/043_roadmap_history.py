"""Keep progress, attempts and gaps apart per Roadmap (LABS01-251).

``artifact_id`` is NULL for a learner with no forge, and for records that
predate this migration and could belong to more than one Roadmap. A record is
attributed only when its Node is in exactly one of the learner's Roadmaps.

The live row of a repeated Node is the one exception that adds a row: opening
or forging a Roadmap used to overwrite its status, so that status belongs to
the active Roadmap. The original row keeps the ticks and the old feedback.

Do not roll back the application alone: an older release would mix Roadmaps.
Downgrade first. It parks what the old shape cannot hold in ``*_parked_043``,
and a later upgrade puts it back.
"""

from alembic import op

revision = "043_roadmap_history"
down_revision = "042_privacy_controls"
branch_labels = None
depends_on = None

_SCOPED = ("user_skill_nodes", "validations", "knowledge_gaps")
# What already occupies the slot a legacy record would move to. Only possible
# after a downgrade and a second upgrade.
_TAKEN = {
    "user_skill_nodes": "taken.skill_node_id = record.skill_node_id",
    "validations": "FALSE",
    "knowledge_gaps": "taken.skill_node_id = record.skill_node_id"
    " AND taken.concept = record.concept",
}
# table, unique constraint, columns that identify a row inside one Roadmap
_UNIQUE = (
    ("user_skill_nodes", "uq_user_skill_node", "user_id, skill_node_id"),
    (
        "knowledge_gaps",
        "uq_knowledge_gap_user_node_concept",
        "user_id, skill_node_id, concept",
    ),
)


def upgrade() -> None:
    # A previous downgrade keeps these columns.
    for table in _SCOPED:
        op.execute(f"""
            ALTER TABLE {table} ADD COLUMN IF NOT EXISTS artifact_id BIGINT
            REFERENCES forge_artifacts (id) ON DELETE CASCADE
        """)
        op.execute(
            f"CREATE INDEX IF NOT EXISTS ix_{table}_artifact_id ON {table} (artifact_id)",
        )
    op.execute("""
        ALTER TABLE user_skill_nodes
        ADD COLUMN IF NOT EXISTS review_recommended BOOLEAN NOT NULL DEFAULT FALSE
    """)
    op.execute("""
        ALTER TABLE validations
        ADD COLUMN IF NOT EXISTS modality VARCHAR(16),
        ADD COLUMN IF NOT EXISTS outcome JSONB
    """)
    for table, constraint, columns in _UNIQUE:
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT {constraint}")
        op.execute(f"""
            ALTER TABLE {table} ADD CONSTRAINT {constraint}
            UNIQUE NULLS NOT DISTINCT ({columns}, artifact_id)
        """)
        op.execute(f"""
            DO $$ BEGIN
                IF to_regclass('{table}_parked_043') IS NOT NULL THEN
                    INSERT INTO {table} SELECT * FROM {table}_parked_043
                    ON CONFLICT DO NOTHING;
                    DROP TABLE {table}_parked_043;
                END IF;
            END $$
        """)

    op.execute("""
        CREATE TEMP TABLE roadmap_node_043 ON COMMIT DROP AS
        SELECT DISTINCT artifact.user_id, artifact.id AS artifact_id, artifact.is_active,
               node ->> 'node_id' AS node_id
        FROM forge_artifacts AS artifact,
             jsonb_array_elements(
                 CASE WHEN jsonb_typeof(artifact.snapshot) = 'array'
                      THEN artifact.snapshot ELSE '[]'::jsonb END
             ) AS node
        WHERE node ->> 'node_id' IS NOT NULL
    """)
    for table in _SCOPED:
        op.execute(f"""
            UPDATE {table} AS record SET artifact_id = only_one.artifact_id
            FROM (
                SELECT user_id, node_id, min(artifact_id) AS artifact_id
                FROM roadmap_node_043 GROUP BY user_id, node_id HAVING count(*) = 1
            ) AS only_one
            WHERE record.artifact_id IS NULL
              AND record.user_id = only_one.user_id
              AND record.skill_node_id = only_one.node_id
              AND NOT EXISTS (
                  SELECT 1 FROM {table} AS taken
                  WHERE {_TAKEN[table]}
                    AND taken.user_id = record.user_id
                    AND taken.artifact_id = only_one.artifact_id
              )
        """)
    op.execute("""
        INSERT INTO user_skill_nodes (
            id, user_id, skill_node_id, artifact_id, status, mastery_score, priority,
            rationale, evidence, checklist_progress
        )
        SELECT gen_random_uuid(), live.user_id, live.skill_node_id, node.artifact_id,
               live.status, live.mastery_score, live.priority, live.rationale,
               CASE jsonb_typeof(live.evidence)
                   WHEN 'object' THEN live.evidence
                       || '{"validation": null, "remediation": []}'::jsonb
                   ELSE COALESCE((
                       SELECT jsonb_agg(item) FROM jsonb_array_elements(live.evidence) AS item
                       WHERE item ->> 'type' IN ('metadata', 'task', 'reference')
                         AND COALESCE(item ->> 'id', '') NOT LIKE 'gap-rem-%'
                   ), '[]'::jsonb)
               END,
               '{}'::jsonb
        FROM user_skill_nodes AS live
        JOIN roadmap_node_043 AS node
          ON node.user_id = live.user_id AND node.node_id = live.skill_node_id
         AND node.is_active
        WHERE live.artifact_id IS NULL
        ON CONFLICT DO NOTHING
    """)


def downgrade() -> None:
    for table, constraint, columns in _UNIQUE:
        # The old release reads one row per Node: the open Roadmap, else the newest.
        op.execute(f"""
            CREATE TABLE {table}_parked_043 AS
            SELECT record.* FROM {table} AS record
            JOIN (
                SELECT row_.id, row_number() OVER (
                    PARTITION BY {", ".join("row_." + c for c in columns.split(", "))}
                    ORDER BY COALESCE(artifact.is_active, FALSE) DESC, row_.updated_at DESC
                ) AS place
                FROM {table} AS row_
                LEFT JOIN forge_artifacts AS artifact ON artifact.id = row_.artifact_id
            ) AS ranked ON ranked.id = record.id
            WHERE ranked.place > 1
        """)
        # Parked records still go away with the account or the Roadmap.
        op.execute(f"""
            ALTER TABLE {table}_parked_043
            ADD FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
            ADD FOREIGN KEY (artifact_id) REFERENCES forge_artifacts (id) ON DELETE CASCADE
        """)
        op.execute(f"DELETE FROM {table} WHERE id IN (SELECT id FROM {table}_parked_043)")
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT {constraint}")
        op.execute(f"ALTER TABLE {table} ADD CONSTRAINT {constraint} UNIQUE ({columns})")
