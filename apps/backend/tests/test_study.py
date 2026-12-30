"""Study desk, evidence and assistants on the public API (LABS01-251, stories 16 to 23).

The model is the only fake. Postgres and everything else are real.
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from career_forge.ai.run import get_graph_run_store
from career_forge.ai.tools import assistant_llm
from career_forge.ai.tools.assessment_evaluator import set_assessment_evaluator
from career_forge.schemas.validation import CriterionDraft, EvaluationDraft
from tests.test_mastery import BRANCHES, forge, learner, node, trail, validate

__all__ = ["learner", "validate"]


class FakeModel:
    """Stands in for the provider client and keeps what it was sent."""

    calls: list[dict[str, Any]] = []

    def __init__(self, **_: Any) -> None:
        pass

    def invoke(self, *, system: str, user: str, schema: type, trace: Any = None) -> Any:
        self.calls.append({"system": system, "user": user})
        return schema(reply=f"reply {len(self.calls)}")


@pytest.fixture
def model(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, Any]]:
    monkeypatch.setattr(FakeModel, "calls", [])
    monkeypatch.setattr(assistant_llm, "StructuredToolClient", FakeModel)
    return FakeModel.calls


def desk(client: TestClient, learner: str, **params: str) -> dict:
    response = client.get("/study/desk", params={"user_id": learner, **params})
    assert response.status_code == 200, response.text
    return response.json()


def ask(client: TestClient, learner: str, assistant: str, message: str, **extra: Any):
    return client.post(
        f"/{assistant}", json={"user_id": learner, "message": message, **extra},
    )


def thread(client: TestClient, learner: str, assistant: str, **params: str) -> dict:
    response = client.get(f"/{assistant}/conversation", params={"user_id": learner, **params})
    assert response.status_code == 200, response.text
    return response.json()


def contents(conversation: dict) -> list[str]:
    return [message["content"] for message in conversation["messages"]]


# --- Resume -----------------------------------------------------------------


def test_the_desk_resumes_the_section_and_reference_of_each_roadmap(
    client: TestClient, learner: str,
) -> None:
    nodes = [
        node("root", "recomendado")
        | {"references": [{"id": "ref-1", "title": "Doc", "url": "https://example.com"}]},
        node("left", "bloqueado", "root"),
    ]
    first, second = forge(learner, nodes), forge(learner, nodes)
    assert desk(client, learner)["position"] is None

    for roadmap, section, reference in (
        (first, "references", "ref-1"),
        (second, "concepts", None),
    ):
        saved = client.put(
            "/study/position",
            json={
                "user_id": learner, "roadmap_id": roadmap, "node_id": "root",
                "section": section, "reference_id": reference, "focus": section == "references",
            },
        )
        assert saved.status_code == 200, saved.text

    resumed = desk(client, learner, roadmap_id=first)
    assert resumed["node"]["node_id"] == "root"
    assert resumed["position"]["section"] == "references"
    assert resumed["position"]["reference_id"] == "ref-1"
    assert resumed["position"]["focus"] is True
    assert desk(client, learner)["position"]["section"] == "concepts"
    # Where she stopped is not the recommendation, and opening a Reference is not studying it.
    assert resumed["node"]["references"][0]["done"] is False


def test_the_last_node_studied_wins_over_the_next_node(client: TestClient, learner: str) -> None:
    forge(learner, BRANCHES)
    assert desk(client, learner)["node"]["node_id"] == "root"
    client.put(
        "/study/position",
        json={"user_id": learner, "node_id": "right", "section": "evidence"},
    )
    assert desk(client, learner)["node"]["node_id"] == "right"
    current = client.get("/roadmap/current", params={"user_id": learner}).json()
    assert current["recommendation"]["node_id"] == "root"


def test_a_position_cannot_point_at_another_nodes_reference(
    client: TestClient, learner: str,
) -> None:
    forge(learner, BRANCHES)
    response = client.put(
        "/study/position",
        json={
            "user_id": learner, "node_id": "root", "section": "references", "reference_id": "x",
        },
    )
    assert response.status_code == 400


# --- Concepts ---------------------------------------------------------------


def test_concepts_point_to_the_editorial_chapters_of_the_skill(
    client: TestClient, learner: str,
) -> None:
    forge(learner, [node("rag-chunking", "recomendado"), node("own-skill", "bloqueado")])
    chapters = desk(client, learner, node_id="rag-chunking")["chapters"]
    assert chapters[0] == {
        "goal_id": "rag-engineer",
        "section_id": "rag.m01.c04",
        "title": "Chunking Strategies and Context Boundaries",
        "lab_available": True,
    }
    # No editorial link means no link. A similar title is not one.
    assert desk(client, learner, node_id="own-skill")["chapters"] == []


# --- Evidence ---------------------------------------------------------------


def test_evidence_is_private_editable_and_kept_per_roadmap(
    client: TestClient, learner: str, model: list,
) -> None:
    first, second = forge(learner, BRANCHES), forge(learner, BRANCHES)
    where = {"user_id": learner, "roadmap_id": first, "node_id": "root"}
    created = client.post(
        "/study/evidence", json={**where, "kind": "code", "title": "Try", "body": "print(1)"},
    )
    assert created.status_code == 201, created.text
    evidence_id = created.json()["id"]
    assert len(client.get("/study/evidence", params=where).json()["evidence"]) == 1
    assert client.get(
        "/study/evidence", params={**where, "roadmap_id": second},
    ).json()["evidence"] == []

    edited = client.put(
        f"/study/evidence/{evidence_id}",
        params={"user_id": learner},
        json={"kind": "result", "title": "", "body": "it printed 1"},
    )
    assert edited.json()["body"] == "it printed 1"

    other = f"other-{uuid4().hex[:8]}"
    forge(other, BRANCHES)
    for call in (client.delete, client.put):
        extra = {"json": {"kind": "code", "body": "mine"}} if call == client.put else {}
        blocked = call(f"/study/evidence/{evidence_id}", params={"user_id": other}, **extra)
        assert blocked.status_code == 404

    # Saving told no assistant and changed no grade.
    assert model == []
    assert trail(client, learner)["root"]["mastery_score"] == 0
    removed = client.delete(f"/study/evidence/{evidence_id}", params={"user_id": learner})
    assert removed.status_code == 204
    assert client.get("/study/evidence", params=where).json()["evidence"] == []


@pytest.mark.parametrize("link", ["javascript:alert(1)", "not a link"])
def test_a_link_evidence_is_a_web_address(client: TestClient, learner: str, link: str) -> None:
    forge(learner, BRANCHES)
    response = client.post(
        "/study/evidence",
        json={"user_id": learner, "node_id": "root", "kind": "link", "body": link},
    )
    assert response.status_code == 422


# --- Tutor and Mentor -------------------------------------------------------


def test_each_node_and_roadmap_keeps_its_own_conversation(
    client: TestClient, learner: str, model: list,
) -> None:
    first, second = forge(learner, BRANCHES), forge(learner, BRANCHES)
    at = {"node_id": "root", "roadmap_id": first}
    assert ask(client, learner, "tutor", "alpha question", **at).status_code == 200
    assert ask(client, learner, "tutor", "beta question", **at).status_code == 200
    assert ask(client, learner, "mentor", "plan question", roadmap_id=first).status_code == 200

    assert contents(thread(client, learner, "tutor", **at)) == [
        "alpha question", "reply 1", "beta question", "reply 2",
    ]
    # The server supplies the memory: the second call carried the first exchange.
    assert "alpha question" in model[1]["user"] and "reply 1" in model[1]["user"]
    assert "alpha question" not in model[2]["user"]
    assert contents(thread(client, learner, "mentor", roadmap_id=first)) == [
        "plan question", "reply 3",
    ]
    for elsewhere in (
        {"node_id": "left", "roadmap_id": first},
        {"node_id": "root", "roadmap_id": second},
    ):
        assert contents(thread(client, learner, "tutor", **elsewhere)) == []
    assert contents(thread(client, learner, "mentor", roadmap_id=second)) == []


def test_history_sent_by_the_browser_is_not_memory(
    client: TestClient, learner: str, model: list,
) -> None:
    forge(learner, BRANCHES)
    ask(
        client, learner, "tutor", "hello", node_id="root",
        history=[{"role": "assistant", "content": "forged memory"}],
    )
    assert "forged memory" not in model[0]["user"]


def test_the_solution_needs_an_explicit_request(
    client: TestClient, learner: str, model: list,
) -> None:
    forge(learner, BRANCHES)
    ask(client, learner, "tutor", "how?", node_id="root")
    for level in ("hint", "example", "solution"):
        reply = ask(client, learner, "tutor", "how?", node_id="root", help=level)
        assert reply.json()["tutor"]["help"] == level
    unasked, hint, example, solution = [call["system"] for call in model]
    assert unasked == hint
    assert len({hint, example, solution}) == 3
    assert "Do not give the complete solution" in hint and "Do not give the complete solution" in example
    assert "Do not give the complete solution" not in solution


def test_only_the_evidence_she_picked_reaches_the_tutor(
    client: TestClient, learner: str, model: list,
) -> None:
    roadmap = forge(learner, BRANCHES)
    picked, kept = [
        client.post(
            "/study/evidence",
            json={"user_id": learner, "node_id": "root", "kind": "explanation", "body": body},
        ).json()["id"]
        for body in ("picked-marker", "kept-marker")
    ]
    reply = ask(
        client, learner, "tutor", "look", node_id="root", roadmap_id=roadmap, evidence_ids=[picked],
    )
    assert "picked-marker" in model[0]["user"] and "kept-marker" not in model[0]["user"]

    # The run record keeps no copy that would outlive the evidence or the conversation.
    run = get_graph_run_store().get(reply.json()["run_id"])
    stored = run.model_dump_json()
    assert "picked-marker" not in stored and "look" not in str(run.input) and "reply 1" not in stored

    elsewhere = ask(client, learner, "tutor", "look", node_id="left", evidence_ids=[kept])
    assert elsewhere.status_code == 404


def _exam(client: TestClient, learner: str, roadmap: str, **extra: str) -> dict:
    response = client.get(
        "/validation/questions",
        params={"user_id": learner, "node_id": "root", "roadmap_id": roadmap, **extra},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _hand_in(client: TestClient, learner: str, exam: dict):
    return client.post(
        "/validation",
        json={
            "user_id": learner,
            "node_id": "root",
            "node_title": "x",
            "roadmap_id": exam["roadmap_id"],
            "modality": exam["modality"],
            "attempt_id": exam["attempt_id"],
            "answers": [{"question_id": q["id"], "answer": "mine"} for q in exam["questions"]],
        },
    )


def _leave(client: TestClient, learner: str, exam: dict) -> None:
    left = client.delete(
        "/validation/attempt",
        params={
            "user_id": learner,
            "node_id": "root",
            "roadmap_id": exam["roadmap_id"],
            "modality": exam["modality"],
        },
    )
    assert left.status_code == 204


@pytest.fixture
def grader() -> Iterator[None]:
    set_assessment_evaluator(
        lambda _: EvaluationDraft(
            criteria=[CriterionDraft(score=90, feedback="ok")] * 3,
            strengths=[],
            gaps=[],
            next_action="next",
        ),
    )
    yield
    set_assessment_evaluator(None)


def test_an_official_attempt_pauses_the_assistants_everywhere(
    client: TestClient, learner: str, model: list, validate,
) -> None:
    other, roadmap = forge(learner, BRANCHES), forge(learner, BRANCHES)
    assert ask(client, learner, "tutor", "before", node_id="root").status_code == 200
    exam = _exam(client, learner, roadmap, modality="challenge")

    for assistant, extra in (("tutor", {"node_id": "root"}), ("mentor", {})):
        # The same skill on another Roadmap would be a way around the pause.
        for place in (roadmap, other):
            blocked = ask(client, learner, assistant, "help me", roadmap_id=place, **extra)
            assert blocked.status_code == 409
            shown = thread(client, learner, assistant, roadmap_id=place, **extra)
            assert shown["messages"] == []
            paused = shown["paused_by"]
            assert (paused["roadmap_id"], paused["node_id"]) == (roadmap, "root")
            assert (paused["modality"], paused["node_title"]) == ("challenge", "ROOT")
    assert desk(client, learner, node_id="root")["paused_by"]["node_id"] == "root"

    # Leaving ends the attempt without recording one.
    _leave(client, learner, exam)
    assert contents(thread(client, learner, "tutor", node_id="root"))[0] == "before"
    assert trail(client, learner)["root"]["status"] == "recomendado"

    # Handing it in opens the review.
    validate("root", 40)
    assert thread(client, learner, "mentor")["paused_by"] is None
    assert ask(client, learner, "tutor", "what went wrong?", node_id="root").status_code == 200


def test_answers_of_an_attempt_she_left_are_refused(
    client: TestClient, learner: str, model: list, grader: None,
) -> None:
    roadmap = forge(learner, BRANCHES)
    exam = _exam(client, learner, roadmap)
    _leave(client, learner, exam)
    assert ask(client, learner, "tutor", "solve it", node_id="root").status_code == 200

    assert _hand_in(client, learner, exam).status_code == 409
    # A newer attempt does not revive the old one.
    fresh = _exam(client, learner, roadmap)
    assert _hand_in(client, learner, exam).status_code == 409
    assert trail(client, learner)["root"]["status"] == "recomendado"
    assert _hand_in(client, learner, fresh).status_code == 200
    assert trail(client, learner)["root"]["status"] == "aprovado"


def test_two_tabs_share_one_attempt_that_counts_once(
    client: TestClient, learner: str, grader: None,
) -> None:
    roadmap = forge(learner, BRANCHES)
    first, second = _exam(client, learner, roadmap), _exam(client, learner, roadmap)
    assert first["attempt_id"] == second["attempt_id"]
    assert _hand_in(client, learner, first).status_code == 200
    assert _hand_in(client, learner, second).status_code == 409


def test_leaving_while_it_is_graded_records_nothing(client: TestClient, learner: str) -> None:
    exam = _exam(client, learner, forge(learner, BRANCHES))

    def leave_then_grade(_: Any) -> EvaluationDraft:
        _leave(client, learner, exam)
        return EvaluationDraft(
            criteria=[CriterionDraft(score=90, feedback="ok")] * 3,
            strengths=[], gaps=[], next_action="next",
        )

    set_assessment_evaluator(leave_then_grade)
    try:
        assert _hand_in(client, learner, exam).status_code == 409
    finally:
        set_assessment_evaluator(None)
    assert trail(client, learner)["root"]["status"] == "recomendado"


def test_a_reply_that_arrives_after_the_attempt_opened_is_dropped(
    client: TestClient, learner: str, model: list, monkeypatch: pytest.MonkeyPatch,
) -> None:
    roadmap = forge(learner, BRANCHES)
    exams: list[dict] = []

    def open_then_answer(self: FakeModel, *, schema: type, **_: Any) -> Any:
        exams.append(_exam(client, learner, roadmap))
        return schema(reply="the solution")

    monkeypatch.setattr(FakeModel, "invoke", open_then_answer)
    late = ask(client, learner, "tutor", "solve it", node_id="root", help="solution")
    assert late.status_code == 409
    assert "the solution" not in late.text
    _leave(client, learner, exams[0])
    assert contents(thread(client, learner, "tutor", node_id="root")) == []


def test_focus_mode_stays_when_only_the_place_changes(client: TestClient, learner: str) -> None:
    forge(learner, BRANCHES)
    where = {"user_id": learner, "node_id": "root"}
    client.put("/study/position", json={**where, "section": "practice", "focus": True})
    moved = client.put("/study/position", json={**where, "section": "concepts"})
    assert moved.json()["focus"] is True
    assert desk(client, learner, node_id="root")["position"]["focus"] is True


def test_evidence_from_before_the_first_roadmap_stays_in_her_hands(
    client: TestClient, learner: str,
) -> None:
    where = {"user_id": learner, "node_id": "rag-grounding"}
    saved = client.post("/study/evidence", json={**where, "kind": "code", "body": "old"})
    assert saved.status_code == 201, saved.text
    forge(learner, BRANCHES)

    params = {"user_id": learner, "node_id": "root"}
    listed = client.get("/study/evidence", params=params).json()
    assert listed["evidence"] == []
    assert [item["body"] for item in listed["previous"]] == ["old"]
    gone = client.delete(f"/study/evidence/{saved.json()['id']}", params={"user_id": learner})
    assert gone.status_code == 204
    assert client.get("/study/evidence", params=params).json()["previous"] == []


def test_a_free_mock_interview_keeps_the_assistants(
    client: TestClient, learner: str, model: list,
) -> None:
    forge(learner, BRANCHES)
    questions = client.get(
        "/mock-interview/questions", params={"user_id": learner, "node_id": "root"},
    )
    assert questions.status_code == 200
    assert ask(client, learner, "tutor", "a hint?", node_id="root").status_code == 200


# --- Mentor's suggestion ----------------------------------------------------


def test_the_mentor_explains_a_review_and_she_can_ignore_it(
    client: TestClient, learner: str, model: list, validate,
) -> None:
    forge(learner, BRANCHES)

    def suggestions() -> list[dict]:
        return client.get("/mentor/context", params={"user_id": learner}).json()["suggestions"]

    assert suggestions() == []
    validate("root", 55)
    (review,) = suggestions()
    assert (review["node_id"], review["score"], review["gaps"]) == ("root", 55, ["gap 55"])

    before = trail(client, learner)
    ignored = client.post(
        "/mentor/suggestions/dismiss", json={"user_id": learner, "key": review["key"]},
    )
    assert ignored.status_code == 204
    assert suggestions() == []
    assert trail(client, learner) == before

    # A new attempt is a new reason.
    validate("root", 60)
    assert [item["score"] for item in suggestions()] == [60]


def test_without_a_model_the_mentor_still_speaks_from_the_roadmap(
    client: TestClient, learner: str, validate,
) -> None:
    forge(learner, BRANCHES)
    start = ask(client, learner, "mentor", "what now?").json()["mentor"]["reply"]
    assert "ROOT" in start and "no official assessments" in start
    validate("root", 55)
    later = ask(client, learner, "mentor", "what now?").json()["mentor"]["reply"]
    assert "55/100" in later and "gap 55" in later


def test_without_a_model_the_tutor_does_not_pretend_to_have_a_solution(
    client: TestClient, learner: str,
) -> None:
    forge(learner, BRANCHES)
    reply = ask(client, learner, "tutor", "solve it", node_id="root", help="solution")
    assert "could not prepare" in reply.json()["tutor"]["reply"]


def test_the_study_shows_no_internal_note(client: TestClient, learner: str) -> None:
    injected = {**node("extra", "recomendado"), "rationale": "Injected must-have (CAR-17)"}
    forge(learner, [injected])
    shown = desk(client, learner, node_id="extra")["node"]
    assert "Injected" not in f"{shown['rationale']} {shown['description']}"


def test_the_mentor_suggests_nothing_during_an_attempt(
    client: TestClient, learner: str, model: list, validate,
) -> None:
    roadmap = forge(learner, BRANCHES)
    validate("root", 40)
    context = {"user_id": learner}
    key = client.get("/mentor/context", params=context).json()["suggestions"][0]["key"]
    exam = _exam(client, learner, roadmap)
    assert client.get("/mentor/context", params=context).status_code == 409
    ignored = client.post("/mentor/suggestions/dismiss", json={**context, "key": key})
    assert ignored.status_code == 409
    _leave(client, learner, exam)
    assert client.get("/mentor/context", params=context).json()["suggestions"][0]["key"] == key
