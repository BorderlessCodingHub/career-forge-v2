"""042 bounds existing links on real rows, and a downgrade never reopens one.

Runs in its own schema so the shared test database stays at head.
"""

from __future__ import annotations

import importlib.util
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Connection, text

from career_forge.db.session import SessionLocal

_PATH = Path(__file__).parents[1] / "alembic/versions/042_privacy_controls.py"
_SCHEMA = "migration_042_test"


def _run(connection: Connection, step: str) -> None:
    spec = importlib.util.spec_from_file_location("migration_042", _PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    with Operations.context(MigrationContext.configure(connection)):
        getattr(module, step)()


@pytest.fixture
def before_042() -> Iterator[Connection]:
    with SessionLocal() as session:
        connection = session.connection()
        # Everything rolls back, including the schema.
        connection.execute(text(f"CREATE SCHEMA {_SCHEMA}"))
        connection.execute(text(f"SET LOCAL search_path TO {_SCHEMA}"))
        for statement in (
            "CREATE TABLE users (id INT PRIMARY KEY)",
            "CREATE TABLE forge_artifacts (id INT PRIMARY KEY, goal_id TEXT, snapshot JSONB)",
            """CREATE TABLE forge_access_tokens (
                id INT PRIMARY KEY, artifact_id INT, role TEXT,
                expires_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ)""",
            "INSERT INTO users VALUES (1)",
            """INSERT INTO forge_artifacts VALUES (1, 'rag-engineer', '[{"node_id": "a"}]')""",
            """INSERT INTO forge_access_tokens VALUES
                (1, 1, 'share', NULL, NULL),
                (2, 1, 'share', now() + interval '3 days', NULL),
                (3, 1, 'share', NULL, now()),
                (4, 1, 'share', now() - interval '1 day', NULL),
                (5, 1, 'resume', now() + interval '7 days', NULL)""",
        ):
            connection.execute(text(statement))
        yield connection
        session.rollback()


def _links(connection: Connection) -> dict[int, tuple]:
    rows = connection.execute(text("""
        SELECT id, round(extract(epoch FROM expires_at - now()) / 86400)::int,
               legacy_share, shared_snapshot
        FROM forge_access_tokens ORDER BY id
    """))
    return {row[0]: tuple(row[1:]) for row in rows}


def test_upgrade_bounds_only_links_that_still_open(before_042: Connection) -> None:
    _run(before_042, "upgrade")
    frozen = {"goal_id": "rag-engineer", "snapshot": [{"node_id": "a"}]}
    assert _links(before_042) == {
        1: (30, True, frozen),
        2: (3, True, frozen),
        3: (None, False, None),
        4: (-1, False, None),
        5: (7, False, None),
    }


def test_downgrade_closes_every_share_and_keeps_the_learners_choices(
    before_042: Connection,
) -> None:
    _run(before_042, "upgrade")
    before_042.execute(text("UPDATE users SET deletion_requested_at = now()"))
    _run(before_042, "downgrade")
    open_links = before_042.execute(
        text("SELECT id FROM forge_access_tokens WHERE revoked_at IS NULL")
    ).scalars()
    assert list(open_links) == [5]
    _run(before_042, "upgrade")
    kept = before_042.execute(text("SELECT deletion_requested_at FROM users")).scalar()
    assert kept is not None
