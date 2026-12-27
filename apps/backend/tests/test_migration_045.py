"""045 discards the résumé files already stored, and nothing else."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text

from career_forge.db.session import SessionLocal

_PATH = Path(__file__).parents[1] / "alembic/versions/045_discard_raw_cv.py"
_CV = {"filename": "RAW.pdf", "content_base64": "RAW", "extracted_text": "RAW"}


def test_only_the_file_and_its_text_leave() -> None:
    spec = importlib.util.spec_from_file_location("migration_045", _PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    intake = {"goal_id": "rag", "cv": _CV, "cv_signals": {"skills": ["Python"]}}
    event = {"data": {"input": {"session": {"intake": intake}}}}
    with SessionLocal() as session:
        connection = session.connection()
        # Everything rolls back, including the schema.
        connection.execute(text("CREATE SCHEMA migration_045_test"))
        connection.execute(text("SET LOCAL search_path TO migration_045_test"))
        for statement in (
            "CREATE TABLE profiles (id INT, diagnosis JSONB)",
            "CREATE TABLE diagnosis_sessions (id INT, intake JSONB)",
            """CREATE TABLE graph_runs (id INT, input JSONB, output JSONB, raw_events JSONB,
                normalized_events JSONB)""",
            "INSERT INTO profiles VALUES (2, NULL), (3, '{\"cv\": \"a plain word\"}')",
        ):
            connection.execute(text(statement))
        connection.execute(
            text("INSERT INTO profiles VALUES (1, CAST(:it AS jsonb))"),
            {"it": json.dumps({"version": 2, "intake": intake})},
        )
        connection.execute(
            text("INSERT INTO diagnosis_sessions VALUES (1, CAST(:it AS jsonb))"),
            {"it": json.dumps(intake)},
        )
        connection.execute(
            text("INSERT INTO graph_runs VALUES (1, '{}', NULL, CAST(:it AS jsonb), '[]')"),
            {"it": json.dumps([event])},
        )
        with Operations.context(MigrationContext.configure(connection)):
            module.upgrade()
            module.downgrade()
        kept = connection.execute(
            text("""SELECT (SELECT diagnosis FROM profiles WHERE id = 1),
                (SELECT intake FROM diagnosis_sessions),
                (SELECT raw_events FROM graph_runs), (SELECT output FROM graph_runs),
                (SELECT diagnosis FROM profiles WHERE id = 3)"""),
        ).one()
        session.rollback()
    clean = {**intake, "cv": None}
    assert kept[0] == {"version": 2, "intake": clean}
    assert kept[1] == clean
    assert kept[2] == [{"data": {"input": {"session": {"intake": clean}}}}]
    assert kept[3] is None
    assert kept[4] == {"cv": "a plain word"}
