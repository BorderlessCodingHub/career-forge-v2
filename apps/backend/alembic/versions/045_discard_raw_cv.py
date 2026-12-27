"""Discard the résumé files and their text already stored (LABS01-251).

Earlier releases kept the PDF and its text on the profile, on the diagnosis
session and on run records. Only the signals stay. The files are not kept
anywhere, so a downgrade cannot bring them back. An older release reads a
profile without a file as one that never had a résumé.
"""

import json
from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "045_discard_raw_cv"
down_revision = "044_study_assistance"
branch_labels = None
depends_on = None

_COLUMNS = {
    "profiles": ("diagnosis",),
    "diagnosis_sessions": ("intake",),
    "graph_runs": ("input", "output", "raw_events", "normalized_events"),
}


def _without_file(value: Any) -> Any:
    """The same payload, with every attached résumé taken out."""
    if isinstance(value, list):
        return [_without_file(item) for item in value]
    if isinstance(value, dict):
        return {
            key: None if key == "cv" and isinstance(item, dict) and "content_base64" in item
            else _without_file(item)
            for key, item in value.items()
        }
    return value


def upgrade() -> None:
    connection = op.get_bind()
    for table, columns in _COLUMNS.items():
        holds_file = " OR ".join(f"{name}::text LIKE '%content_base64%'" for name in columns)
        ids = connection.scalars(sa.text(f"SELECT id FROM {table} WHERE {holds_file}")).all()
        changes = ", ".join(f"{name} = CAST(:{name} AS jsonb)" for name in columns)
        for row_id in ids:
            # One row at a time: a file can be several megabytes.
            row = connection.execute(
                sa.text(f"SELECT {', '.join(columns)} FROM {table} WHERE id = :id"),
                {"id": row_id},
            ).one()
            cleaned = {
                name: None if value is None else json.dumps(_without_file(value))
                for name, value in zip(columns, row, strict=True)
            }
            connection.execute(
                sa.text(f"UPDATE {table} SET {changes} WHERE id = :id"),
                {"id": row_id, **cleaned},
            )


def downgrade() -> None:
    """Nothing to restore: the files were discarded on purpose."""
