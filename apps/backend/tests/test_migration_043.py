"""043 attributes old records only when one Roadmap can own them, and goes back.

Runs in its own schema so the shared test database stays at head.
"""

from __future__ import annotations

import importlib.util
import json
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Connection, text

from career_forge.db.session import SessionLocal

_PATH = Path(__file__).parents[1] / "alembic/versions/043_roadmap_history.py"
_SCHEMA = "migration_043_test"
_U = "00000000-0000-0000-0000-0000000000"


def _run(connection: Connection, step: str) -> None:
    spec = importlib.util.spec_from_file_location("migration_043", _PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    connection.execute(text("DROP TABLE IF EXISTS roadmap_node_043"))
    with Operations.context(MigrationContext.configure(connection)):
        getattr(module, step)()


@pytest.fixture
def before_043() -> Iterator[Connection]:
    """Learner 1 has Roadmap 10 (nodes solo, both) and the open 20 (both).
    Learner 2 never forged."""
    evidence = json.dumps(
        {
            "checklist": [{"type": "task", "id": "t1"}],
            "validation": {"gaps": ["old gap"]},
            "remediation": [{"type": "task", "id": "gap-rem-x"}],
            "metadata": {"sort_order": 0},
        },
    )
    with SessionLocal() as session:
        connection = session.connection()
        # Everything rolls back, including the schema.
        connection.execute(text(f"CREATE SCHEMA {_SCHEMA}"))
        connection.execute(text(f"SET LOCAL search_path TO {_SCHEMA}"))
        for statement in (
            "CREATE TABLE users (id UUID PRIMARY KEY)",
            """CREATE TABLE forge_artifacts (id BIGINT PRIMARY KEY,
                user_id UUID REFERENCES users ON DELETE CASCADE, is_active BOOL, snapshot JSONB)""",
            """CREATE TABLE user_skill_nodes (id UUID PRIMARY KEY,
                user_id UUID REFERENCES users ON DELETE CASCADE, skill_node_id TEXT, status TEXT,
                mastery_score INT, priority TEXT, rationale TEXT, evidence JSONB,
                checklist_progress JSONB, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT uq_user_skill_node UNIQUE (user_id, skill_node_id))""",
            """CREATE TABLE validations (id UUID PRIMARY KEY,
                user_id UUID REFERENCES users ON DELETE CASCADE, skill_node_id TEXT, score INT)""",
            """CREATE TABLE knowledge_gaps (id UUID PRIMARY KEY,
                user_id UUID REFERENCES users ON DELETE CASCADE, skill_node_id TEXT, concept TEXT,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT uq_knowledge_gap_user_node_concept
                UNIQUE (user_id, skill_node_id, concept))""",
            f"INSERT INTO users VALUES ('{_U}01'), ('{_U}02')",
            f"""INSERT INTO forge_artifacts VALUES
                (10, '{_U}01', FALSE, '[{{"node_id": "solo"}}, {{"node_id": "both"}}]'),
                (20, '{_U}01', TRUE, '[{{"node_id": "both"}}]')""",
            f"""INSERT INTO validations VALUES ('{_U}31', '{_U}01', 'solo', 80),
                ('{_U}32', '{_U}01', 'both', 90), ('{_U}33', '{_U}02', 'solo', 70)""",
            f"""INSERT INTO knowledge_gaps (id, user_id, skill_node_id, concept) VALUES
                ('{_U}41', '{_U}01', 'solo', 'c'), ('{_U}42', '{_U}01', 'both', 'c')""",
        ):
            connection.execute(text(statement))
        for row, user, node_id in (("21", "01", "solo"), ("22", "01", "both"), ("23", "02", "solo")):
            connection.execute(
                text("""INSERT INTO user_skill_nodes
                    (id, user_id, skill_node_id, status, mastery_score, evidence, checklist_progress)
                    VALUES (:id, :user, :node, 'aprovado', 90, CAST(:evidence AS jsonb),
                            '{"tasks": {"t1": true}}')"""),
                {"id": _U + row, "user": _U + user, "node": node_id, "evidence": evidence},
            )
        yield connection
        session.rollback()


def _state(connection: Connection) -> list[tuple]:
    rows = connection.execute(text("""
        SELECT right(user_id::text, 1), skill_node_id, artifact_id, status,
               checklist_progress <> '{}'::jsonb, evidence -> 'validation' ->> 'gaps' IS NOT NULL
        FROM user_skill_nodes ORDER BY 1, 2, 3 NULLS FIRST
    """))
    return [tuple(row) for row in rows]


UPGRADED = [
    # Ambiguous: the original keeps its ticks and feedback, in no Roadmap.
    ("1", "both", None, "aprovado", True, True),
    # The open Roadmap keeps the status it was showing, and nothing else.
    ("1", "both", 20, "aprovado", False, False),
    ("1", "solo", 10, "aprovado", True, True),
    ("2", "solo", None, "aprovado", True, True),
]


def test_upgrade_attributes_only_what_one_roadmap_can_own(before_043: Connection) -> None:
    _run(before_043, "upgrade")
    assert _state(before_043) == UPGRADED
    for table in ("validations", "knowledge_gaps"):
        found = before_043.execute(
            text(f"SELECT artifact_id FROM {table} WHERE user_id = '{_U}01' ORDER BY id"),
        ).scalars()
        assert list(found) == [10, None], table


def test_going_back_and_forth_loses_nothing(before_043: Connection) -> None:
    _run(before_043, "upgrade")
    _run(before_043, "downgrade")
    # One row per Node for the old release: the one of the open Roadmap.
    assert [row[:3] for row in _state(before_043)] == [
        ("1", "both", 20), ("1", "solo", 10), ("2", "solo", None),
    ]
    _run(before_043, "upgrade")
    assert _state(before_043) == UPGRADED


def test_parked_records_leave_with_the_account(before_043: Connection) -> None:
    _run(before_043, "upgrade")
    _run(before_043, "downgrade")
    before_043.execute(text(f"DELETE FROM users WHERE id = '{_U}01'"))
    parked = before_043.execute(text("SELECT count(*) FROM user_skill_nodes_parked_043"))
    assert parked.scalar() == 1  # The other learner's.


def test_work_on_the_older_release_is_added_not_swapped(before_043: Connection) -> None:
    _run(before_043, "upgrade")
    _run(before_043, "downgrade")
    for statement in (
        # The learner validates again on Roadmap 20, badly, then opens 10. The older
        # release closes 20 into its snapshot and writes over the one shared row.
        """UPDATE forge_artifacts SET is_active = NOT is_active""",
        f"""UPDATE user_skill_nodes SET status = 'bloqueado', mastery_score = 0,
            checklist_progress = '{{}}', updated_at = now() + interval '1 minute'
            WHERE user_id = '{_U}01' AND skill_node_id = 'both'""",
        # It drops rows it finds stale, and has its own rule for a weak retry.
        f"DELETE FROM user_skill_nodes WHERE user_id = '{_U}02'",
        f"""UPDATE user_skill_nodes SET status = 'revisar', mastery_score = 30,
            updated_at = now() + interval '1 minute' WHERE skill_node_id = 'solo'""",
    ):
        before_043.execute(text(statement))
    _run(before_043, "upgrade")
    state = _state(before_043)
    assert all(row[3] == "aprovado" for row in state if row[2] != 10 or row[1] != "both")
    assert set(UPGRADED) <= set(state)
    review = before_043.execute(
        text("SELECT artifact_id FROM user_skill_nodes WHERE review_recommended"),
    ).scalars()
    assert list(review) == [10]


def test_the_older_release_opens_a_roadmap_where_it_was_left(before_043: Connection) -> None:
    _run(before_043, "upgrade")
    _run(before_043, "downgrade")
    snapshot = before_043.execute(text("SELECT snapshot FROM forge_artifacts WHERE id = 10"))
    solo = snapshot.scalar()[0]
    assert (solo["node_id"], solo["status"], solo["mastery_score"]) == ("solo", "aprovado", 90)
