"""045 discards stored résumé files and old conversation copies, and nothing else."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text

from career_forge.db.session import SessionLocal

_PATH = Path(__file__).parents[1] / "alembic/versions/045_discard_private_text.py"
_CV = {"filename": "RAW.pdf", "content_base64": "RAW", "extracted_text": "RAW"}


def test_only_the_private_copies_leave() -> None:
    spec = importlib.util.spec_from_file_location("migration_045", _PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    intake = {"goal_id": "rag", "cv": _CV, "cv_signals": {"skills": ["Python"]}}
    with SessionLocal() as session:
        connection = session.connection()
        # Everything rolls back, including the schema.
        connection.execute(text("CREATE SCHEMA migration_045_test"))
        connection.execute(text("SET LOCAL search_path TO migration_045_test"))
        for statement in (
            "CREATE TABLE profiles (id INT, diagnosis JSONB)",
            "CREATE TABLE diagnosis_sessions (id INT, intake JSONB)",
            "CREATE TABLE users (id INT, external_id TEXT)",
            "INSERT INTO users VALUES (1, 'owner')",
            """CREATE TABLE conversation_messages (
                user_id INT, assistant TEXT, skill_node_id TEXT, role TEXT, content TEXT,
                created_at TIMESTAMPTZ)""",
            """CREATE TABLE graph_runs (id INT, graph_name TEXT, input JSONB, output JSONB, raw_events JSONB,
                normalized_events JSONB, user_id TEXT DEFAULT 'owner', error TEXT,
                created_at TIMESTAMPTZ DEFAULT now())""",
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
        for row_id, name, payload in (
            (1, "roadmap_forge", {"profile_diagnosis": {"intake": intake}}),
            (2, "diagnosis_interview", {"session": {"intake": intake}}),
            (3, "tutor", {"message": "RAW question", "reply": "RAW answer"}),
            (4, "validation", {"answers": ["mine"]}),
            (5, "diagnosis_interview", {"phase": "start"}),
        ):
            connection.execute(
                text("""INSERT INTO graph_runs VALUES
                    (:id, :name, CAST(:it AS jsonb), CAST(:it AS jsonb), '[]', '[{}]')"""),
                {"id": row_id, "name": name, "it": json.dumps(payload)},
            )
        with Operations.context(MigrationContext.configure(connection)):
            connection.execute(text("UPDATE graph_runs SET user_id = 'unknown' WHERE id = 3"))
            with pytest.raises(RuntimeError, match="Reconcile"):
                module.upgrade()
            assert connection.scalar(text("SELECT input ->> 'message' FROM graph_runs WHERE id = 3"))
            connection.execute(text("UPDATE graph_runs SET user_id = 'owner' WHERE id = 3"))
            module.upgrade()
            module.downgrade()
            module.upgrade()
        assert connection.scalar(text("SELECT count(*) FROM conversation_messages")) == 2
        assert set(connection.scalars(text("SELECT content FROM conversation_messages"))) == {
            "RAW question", "RAW answer",
        }
        profiles = dict(connection.execute(text("SELECT id, diagnosis FROM profiles")).all())
        held = connection.scalar(text("SELECT intake FROM diagnosis_sessions"))
        runs = {
            row[0]: tuple(row[1:])
            for row in connection.execute(
                text("SELECT id, input, output, normalized_events FROM graph_runs"),
            )
        }
        session.rollback()
    clean = {**intake, "cv": None}
    assert profiles == {
        1: {"version": 2, "intake": clean}, 2: None, 3: {"cv": "a plain word"},
    }
    assert held == clean
    forged = {"profile_diagnosis": {"intake": {**clean, "cv_signals": None}}}
    assert runs[1] == (forged, forged, [{}])
    assert runs[2] == runs[3] == ({}, None, [])
    assert runs[4] == ({"answers": ["mine"]}, {"answers": ["mine"]}, [{}])
    assert runs[5] == ({"phase": "start"}, {"phase": "start"}, [{}])
