"""048 empties the shared generated skills after each Roadmap has its own copy."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text

from career_forge.db.session import SessionLocal

_PATH = Path(__file__).parents[1] / "alembic/versions/048_generated_skill_owner.py"


def test_the_plan_moves_to_the_roadmap_and_leaves_the_shared_row() -> None:
    spec = importlib.util.spec_from_file_location("migration_048", _PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    with SessionLocal() as session:
        connection = session.connection()
        # Everything rolls back, including the schema.
        for statement in (
            "CREATE SCHEMA migration_048_test",
            "SET LOCAL search_path TO migration_048_test",
            """CREATE TABLE skill_nodes (id TEXT, track_id TEXT, description TEXT,
                prerequisites JSONB, key_concepts JSONB, outcomes JSONB, rubric JSONB)""",
            "CREATE TABLE forge_artifacts (id INT, snapshot JSONB)",
            "CREATE TABLE user_skill_nodes (skill_node_id TEXT, artifact_id INT)",
            """INSERT INTO skill_nodes SELECT id, track, 'PRIVATE', '["p"]', '["c"]', '["o"]', '["r"]'
                FROM (VALUES ('gen', 'ai-generated'), ('old', 'ai-generated'), ('seed', 'rag')) v(id, track)""",
            "INSERT INTO user_skill_nodes VALUES ('gen', 1), ('old', NULL)",
        ):
            connection.execute(text(statement))
        snapshot = [
            {"node_id": "gen", "title": "First"},
            {"node_id": "gen", "prerequisites": [], "key_concepts": ["mine"]},
            {"node_id": "unknown"},
        ]
        connection.execute(
            text("INSERT INTO forge_artifacts VALUES (1, CAST(:s AS jsonb)), (2, '[]')"),
            {"s": json.dumps(snapshot)},
        )
        with Operations.context(MigrationContext.configure(connection)):
            module.upgrade()
            module.downgrade()
            module.upgrade()
        moved = connection.scalar(text("SELECT snapshot FROM forge_artifacts WHERE id = 1"))
        assert moved == [
            {"node_id": "gen", "title": "First", "prerequisites": ["p"], "key_concepts": ["c"]},
            snapshot[1],
            snapshot[2],
        ]
        assert connection.scalar(text("SELECT snapshot FROM forge_artifacts WHERE id = 2")) == []
        rows = {
            row.id: row
            for row in connection.execute(text("SELECT * FROM skill_nodes")).all()
        }
        for shared in ("gen", "old"):
            row = rows[shared]
            assert (row.description, row.key_concepts, row.outcomes, row.rubric) == (None, [], [], [])
        # Without a Roadmap, the order is only in the shared row.
        assert (rows["gen"].prerequisites, rows["old"].prerequisites) == ([], ["p"])
        assert (rows["seed"].description, rows["seed"].rubric) == ("PRIVATE", ["r"])
        session.rollback()
