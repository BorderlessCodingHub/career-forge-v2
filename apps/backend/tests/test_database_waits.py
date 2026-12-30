"""A slow model or a locked row must not stop the API for everyone (LABS01-251)."""

from __future__ import annotations

import asyncio
import time
from collections.abc import AsyncIterator, Callable, Iterator
from contextlib import contextmanager
from threading import Timer
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from career_forge.ai.executor import GraphExecutor
from career_forge.ai.run import set_graph_run_store
from career_forge.ai.tools import mock_interview_mcq
from career_forge.db.models.user import User
from career_forge.db.session import SessionLocal, engine
from career_forge.db.stores.postgres_graph_run import PostgresGraphRunStore
from career_forge.schemas.mentor import MentorRequest
from career_forge.schemas.tutor import TutorRequest
from career_forge.schemas.validation import ValidationRequest
from career_forge.services import assessment_flow, assistant_flow
from tests.test_tutor import NODE_ID, _sync

HELD = 0.8


@pytest.fixture
def learner(client: TestClient) -> str:
    owner = f"waits-{uuid4().hex[:10]}"
    _sync(client, owner)
    return owner


def while_the_model_answers(monkeypatch: pytest.MonkeyPatch, act: Callable[[], None]) -> None:
    events = GraphExecutor._iter_normalized_events

    async def watched(self: GraphExecutor, *args: Any) -> AsyncIterator[dict[str, Any]]:
        act()
        async for item in events(self, *args):
            yield item

    monkeypatch.setattr(GraphExecutor, "_iter_normalized_events", watched)


def _attempt(client: TestClient, learner: str) -> dict[str, Any]:
    who = {"user_id": learner, "node_id": NODE_ID}
    asked = client.get("/validation/questions", params=who).json()
    return {
        **who, "node_title": "x", "attempt_id": asked["attempt_id"],
        "answers": [{"question_id": q["id"], "answer": "my answer"} for q in asked["questions"]],
    }


INTAKE = {
    "goal_id": "rag-engineer", "years_xp": "0-1",
    "motivation": "I want to build production RAG systems with evals.",
}


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/tutor", {"node_id": NODE_ID, "message": "Why?"}),
        ("/mentor", {"message": "Why?"}),
        ("/validation", None),
        ("/diagnosis/interview/start", INTAKE),
        ("/diagnosis/interview/start/stream", INTAKE),
        ("/diagnosis", {**INTAKE, "answers": {"level": "beginner"}}),
    ],
)
def test_no_connection_is_held_while_the_model_answers(
    client: TestClient, learner: str, monkeypatch: pytest.MonkeyPatch, path: str, body: dict | None,
) -> None:
    set_graph_run_store(PostgresGraphRunStore())
    body = {"user_id": learner, **body} if body else _attempt(client, learner)
    held: list[int] = []
    while_the_model_answers(monkeypatch, lambda: held.append(engine.pool.checkedout()))
    response = client.post(path, json=body)
    assert response.status_code == 200, response.text
    assert held == [0]


def test_no_connection_is_held_while_the_mock_interview_is_written(
    client: TestClient, learner: str, monkeypatch: pytest.MonkeyPatch,
) -> None:
    held: list[int] = []

    class Slow:
        async def generate(self, **_: object) -> None:
            held.append(engine.pool.checkedout())
            raise RuntimeError("no key")

    monkeypatch.setattr(mock_interview_mcq, "OpenAiMockInterviewMcqGenerator", Slow)
    response = client.get("/mock-interview/questions", params={"user_id": learner, "node_id": NODE_ID})
    assert response.status_code == 200, response.text
    assert held == [0]


@contextmanager
def _longest_stop() -> Iterator[Callable[[], float]]:
    """How long the event loop stayed without a turn."""
    gaps = [0.0]

    async def beat() -> None:
        last = time.monotonic()
        while True:
            await asyncio.sleep(0.01)
            now = time.monotonic()
            gaps.append(now - last)
            last = now

    task = asyncio.ensure_future(beat())
    try:
        yield lambda: max(gaps)
    finally:
        task.cancel()


@pytest.mark.parametrize("flow", ["tutor", "mentor", "validation"])
def test_a_locked_row_does_not_stop_the_event_loop(
    client: TestClient, learner: str, monkeypatch: pytest.MonkeyPatch, flow: str,
) -> None:
    attempt = _attempt(client, learner) if flow == "validation" else {}

    def lock_her_row() -> None:
        other = SessionLocal()
        other.scalar(select(User.id).where(User.external_id == learner).with_for_update())
        Timer(HELD, other.close).start()

    while_the_model_answers(monkeypatch, lock_her_row)

    async def ask() -> tuple[float, float]:
        started = time.monotonic()
        with _longest_stop() as stopped, SessionLocal() as db:
            await asyncio.sleep(0.02)  # The first beat comes before the flow.
            if flow == "tutor":
                body = TutorRequest(user_id=learner, node_id=NODE_ID, message="Why?")
                await assistant_flow.ask_tutor(db, body)
            elif flow == "mentor":
                await assistant_flow.ask_mentor(db, MentorRequest(user_id=learner, message="Why?"))
            else:
                await assessment_flow.run_validation(db, ValidationRequest.model_validate(attempt))
            # One more turn, so that a stop at the very end is measured too.
            await asyncio.sleep(0.05)
        return stopped(), time.monotonic() - started

    stopped, took = asyncio.run(ask())
    assert took >= HELD * 0.9, "the row was not locked"
    assert stopped < HELD / 2


def test_a_visitor_who_leaves_does_not_lose_the_record_of_the_run() -> None:
    import anyio

    from career_forge.ai.run import GraphRun

    set_graph_run_store(PostgresGraphRunStore())
    run = GraphRun(graph_name="roadmap_forge", user_id="leaves", input={"goal_id": "rag-engineer"})

    async def leave() -> None:
        with anyio.CancelScope() as scope:
            async for _ in await GraphExecutor().execute(run, stream=True):
                run.output = {"seen": True}
                scope.cancel()
                await anyio.sleep(0)

    asyncio.run(leave())
    assert PostgresGraphRunStore().get(run.id).output == {"seen": True}
