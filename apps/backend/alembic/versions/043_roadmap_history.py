"""Keep progress, attempts and gaps apart per Roadmap (LABS01-251).

``artifact_id`` is NULL for a learner with no forge, and for records that
predate this migration and could belong to more than one Roadmap. A record is
attributed only when its Node is in exactly one of the learner's Roadmaps.

The live row of a repeated Node is the one exception that adds a row: opening
or forging a Roadmap used to overwrite its status, so that status belongs to
the active Roadmap. The original row keeps the ticks and the old feedback.

Do not roll back the application alone: an older release would mix Roadmaps.
Downgrade first. It parks a copy in ``*_parked_043``, and a later upgrade puts it
back together with what the learner did on the older release.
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


# The older release kept one row per Node, for whichever Roadmap was open, and
# changed or deleted rows of the others. So the parked copy comes back whole, and
# what the learner did meanwhile is added to it. An approval on either side stays.
_RESTORE_STATE = """
    CREATE TEMP TABLE interim_043 ON COMMIT DROP AS
    SELECT live.*, (
        SELECT artifact.id FROM forge_artifacts AS artifact
        WHERE artifact.user_id = live.user_id AND artifact.is_active
          AND artifact.snapshot @> jsonb_build_array(
              jsonb_build_object('node_id', live.skill_node_id))
    ) AS open_id
    FROM user_skill_nodes AS live
    LEFT JOIN user_skill_nodes_parked_043 AS parked USING (id)
    WHERE parked.id IS NULL OR parked.updated_at <> live.updated_at;

    UPDATE user_skill_nodes AS live
    SET artifact_id = parked.artifact_id, status = parked.status,
        review_recommended = parked.review_recommended,
        mastery_score = parked.mastery_score, priority = parked.priority,
        evidence = parked.evidence, checklist_progress = parked.checklist_progress,
        rationale = parked.rationale, updated_at = parked.updated_at
    FROM user_skill_nodes_parked_043 AS parked WHERE parked.id = live.id;
    INSERT INTO user_skill_nodes
    SELECT parked.* FROM user_skill_nodes_parked_043 AS parked
    WHERE NOT EXISTS (SELECT 1 FROM user_skill_nodes AS live WHERE live.id = parked.id)
    ON CONFLICT DO NOTHING;

    INSERT INTO user_skill_nodes (
        id, user_id, skill_node_id, artifact_id, status, mastery_score, priority,
        rationale, evidence, checklist_progress
    )
    SELECT gen_random_uuid(), user_id, skill_node_id, open_id, status, mastery_score,
           priority, rationale, evidence, checklist_progress
    FROM interim_043 WHERE open_id IS NOT NULL
    ON CONFLICT DO NOTHING;

    UPDATE user_skill_nodes AS kept
    SET evidence = interim.evidence, checklist_progress = interim.checklist_progress
    FROM interim_043 AS interim
    WHERE kept.id = interim.id
      AND kept.artifact_id IS NOT DISTINCT FROM interim.open_id;

    UPDATE user_skill_nodes AS kept
    SET review_recommended = kept.review_recommended OR interim.status = 'revisar'
    FROM interim_043 AS interim
    WHERE kept.user_id = interim.user_id AND kept.skill_node_id = interim.skill_node_id
      AND kept.artifact_id IS NOT DISTINCT FROM interim.open_id
      AND kept.status = 'aprovado';
    UPDATE user_skill_nodes AS kept
    SET status = interim.status, mastery_score = interim.mastery_score
    FROM interim_043 AS interim
    WHERE kept.user_id = interim.user_id AND kept.skill_node_id = interim.skill_node_id
      AND kept.artifact_id IS NOT DISTINCT FROM interim.open_id
      AND kept.status <> 'aprovado' AND interim.status <> 'bloqueado';

    -- Progress on a Roadmap the learner has closed since is in its snapshot.
    UPDATE user_skill_nodes AS kept
    SET status = 'aprovado', mastery_score = (node ->> 'mastery_score')::int
    FROM forge_artifacts AS artifact,
         jsonb_array_elements(artifact.snapshot) AS node
    WHERE kept.artifact_id = artifact.id AND NOT artifact.is_active
      AND kept.skill_node_id = node ->> 'node_id'
      AND kept.status <> 'aprovado' AND node ->> 'status' = 'aprovado';
    DROP TABLE user_skill_nodes_parked_043;
"""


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

    # Only after a downgrade.
    op.execute(f"""
        DO $$ BEGIN
            IF to_regclass('user_skill_nodes_parked_043') IS NOT NULL THEN
                {_RESTORE_STATE}
            END IF;
            IF to_regclass('knowledge_gaps_parked_043') IS NOT NULL THEN
                INSERT INTO knowledge_gaps SELECT * FROM knowledge_gaps_parked_043
                ON CONFLICT DO NOTHING;
                DROP TABLE knowledge_gaps_parked_043;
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
    # An older release opens a Roadmap from its snapshot, so give it the latest.
    op.execute("""
        UPDATE forge_artifacts AS artifact SET snapshot = (
            SELECT jsonb_agg(
                CASE WHEN state.id IS NULL THEN node ELSE node || jsonb_build_object(
                    'status', state.status, 'mastery_score', state.mastery_score) END
                ORDER BY place)
            FROM jsonb_array_elements(artifact.snapshot) WITH ORDINALITY AS item (node, place)
            LEFT JOIN user_skill_nodes AS state
              ON state.artifact_id = artifact.id AND state.skill_node_id = node ->> 'node_id'
        )
        WHERE jsonb_typeof(artifact.snapshot) = 'array'
          AND jsonb_array_length(artifact.snapshot) > 0
    """)
    for table, constraint, columns in _UNIQUE:
        # The old release reads one row per Node: the open Roadmap, else the newest.
        op.execute(f"""
            CREATE TABLE {table}_parked_043 AS SELECT * FROM {table}
        """)
        op.execute(f"""
            DELETE FROM {table} AS record USING (
                SELECT row_.id, row_number() OVER (
                    PARTITION BY {", ".join("row_." + c for c in columns.split(", "))}
                    ORDER BY COALESCE(artifact.is_active, FALSE) DESC, row_.updated_at DESC
                ) AS place
                FROM {table} AS row_
                LEFT JOIN forge_artifacts AS artifact ON artifact.id = row_.artifact_id
            ) AS ranked
            WHERE ranked.id = record.id AND ranked.place > 1
        """)
        # Parked records still go away with the account or the Roadmap.
        op.execute(f"""
            ALTER TABLE {table}_parked_043
            ADD FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
            ADD FOREIGN KEY (artifact_id) REFERENCES forge_artifacts (id) ON DELETE CASCADE
        """)
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT {constraint}")
        op.execute(f"ALTER TABLE {table} ADD CONSTRAINT {constraint} UNIQUE ({columns})")
