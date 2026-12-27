"""Discard private text kept outside its own tables (LABS01-251).

Earlier releases kept the résumé PDF and its text on the profile, on the
diagnosis session and on run records, and a copy of every Tutor and Mentor
exchange on run records. She could not reach or delete those copies.

Nothing keeps what is removed here, so a downgrade cannot bring it back. The
runs keep their cost, status and dates.
"""

import json
from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "045_discard_private_text"
down_revision = "044_study_assistance"
branch_labels = None
depends_on = None

_EMPTY_RUNS = """
    UPDATE graph_runs
    SET input = '{}', output = NULL, raw_events = '[]', normalized_events = '[]'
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
    """Nothing to restore: the files were discarded on purpose."""
