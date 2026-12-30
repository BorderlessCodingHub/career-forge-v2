"""Discard private text kept outside its own tables (LABS01-251).

Earlier releases kept the résumé PDF and its text on the profile, on the
diagnosis session and on run records, and a copy of every Tutor and Mentor
exchange on run records. She could not reach or delete those copies.

Keep old dialogue in the owner's private history, apart from live memory.
The discarded technical copies and résumé attachments cannot be restored.
"""

import json
from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "045_discard_private_text"
down_revision = "044_study_assistance"
branch_labels = None
depends_on = None

# 044 parks conversation_messages across rollback. A rerun sees empty inputs
# for migrated exchanges. The column marks them, so no assistant remembers them. Never guess an owner or attach an old run to a trail.
_ARCHIVE = """
    INSERT INTO conversation_messages
        (user_id, assistant, skill_node_id, archived_run_id, role, content, created_at)
    SELECT u.id, r.graph_name,
        CASE WHEN length(r.input ->> 'node_id') <= 64 THEN NULLIF(r.input ->> 'node_id', '') END,
        r.id::text, msg.role, msg.body, r.created_at
    FROM graph_runs r
    JOIN users u ON u.external_id = r.user_id
    CROSS JOIN LATERAL (VALUES
        (1, 'user', r.input ->> 'message'),
        (2, 'assistant', COALESCE(r.output #>> '{output,reply}', r.output ->> 'reply'))
    ) AS msg(seq, role, body)
    WHERE r.graph_name IN ('tutor','mentor') AND msg.body IS NOT NULL
    ORDER BY r.created_at, r.id, msg.seq
"""

# docs/engineering/DEPLOY-VPS.md has the same query, to run before a deploy.
_UNKNOWN = """
    SELECT r.id::text FROM graph_runs r LEFT JOIN users u ON u.external_id = r.user_id
    WHERE r.graph_name IN ('mentor', 'tutor')
      AND ((r.input - 'user_id' - 'help' - '_trace') <> '{}'
           OR (r.output IS NOT NULL AND r.output <> 'null'::jsonb)
           OR r.raw_events <> '[]'
           OR r.normalized_events <> '[]')
      AND (u.id IS NULL OR r.input ->> 'message' IS NULL
           OR (r.output IS NOT NULL AND r.output <> 'null'::jsonb
               AND COALESCE(r.output #>> '{output,reply}', r.output ->> 'reply') IS NULL))
    ORDER BY r.created_at
"""

_EMPTY_RUNS = """
    UPDATE graph_runs
    SET input = '{}', output = NULL, raw_events = '[]', normalized_events = '[]', error = NULL
    WHERE graph_name IN ('tutor', 'mentor')
       OR (graph_name = 'diagnosis_interview' AND (
            input::text LIKE '%content_base64%' OR raw_events::text LIKE '%content_base64%'
       ))
"""

# A run that forged from a résumé had its signals too. On the profile they are hers.
_COLUMNS = {
    "profiles": ("diagnosis",),
    "diagnosis_sessions": ("intake",),
    "graph_runs": ("input", "output", "raw_events", "normalized_events"),
}


def _cleaned(value: Any, *, signals: bool) -> Any:
    """The same payload without the attached résumé and, for a run, its signals."""
    if isinstance(value, list):
        return [_cleaned(item, signals=signals) for item in value]
    if isinstance(value, dict):
        return {
            key: None
            if (key == "cv" and isinstance(item, dict) and "content_base64" in item)
            or (signals and key == "cv_signals")
            else _cleaned(item, signals=signals)
            for key, item in value.items()
        }
    return value


def upgrade() -> None:
    connection = op.get_bind()
    connection.execute(sa.text("LOCK TABLE graph_runs IN SHARE ROW EXCLUSIVE MODE"))
    unknown = connection.scalars(sa.text(_UNKNOWN)).all()
    if unknown:
        raise RuntimeError(
            f"045 stopped before cleanup: {len(unknown)} old dialogue(s) without a known owner or "
            f"format. Reconcile these graph_runs first: {', '.join(unknown[:20])}"
        )
    connection.execute(sa.text(
        "ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS archived_run_id VARCHAR(64)"
    ))
    connection.execute(sa.text(_ARCHIVE))
    connection.execute(sa.text(_EMPTY_RUNS))
    for table, columns in _COLUMNS.items():
        signals = table == "graph_runs"
        keys = ["content_base64", *(["cv_signals"] if signals else [])]
        holds = " OR ".join(f"{name}::text LIKE '%{key}%'" for name in columns for key in keys)
        ids = connection.scalars(sa.text(f"SELECT id FROM {table} WHERE {holds}")).all()
        changes = ", ".join(f"{name} = CAST(:{name} AS jsonb)" for name in columns)
        for row_id in ids:
            # One row at a time: a file can be several megabytes.
            row = connection.execute(
                sa.text(f"SELECT {', '.join(columns)} FROM {table} WHERE id = :id"),
                {"id": row_id},
            ).one()
            cleaned = {
                name: None if value is None else json.dumps(_cleaned(value, signals=signals))
                for name, value in zip(columns, row, strict=True)
            }
            connection.execute(
                sa.text(f"UPDATE {table} SET {changes} WHERE id = :id"),
                {"id": row_id, **cleaned},
            )


def downgrade() -> None:
    """Nothing to restore: the files were discarded on purpose. The added column can stay."""
