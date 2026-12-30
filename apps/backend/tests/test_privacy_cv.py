"""The résumé is read once. Only what she confirms stays (LABS01-251, story 28)."""

from __future__ import annotations

from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from career_forge import sentry_setup
from career_forge.ai.run import set_graph_run_store
from career_forge.db.session import SessionLocal
from career_forge.db.stores.postgres_graph_run import PostgresGraphRunStore
from career_forge.schemas.diagnosis_interview import PROFILE_DIMENSION_LABELS
from career_forge.services.cv import extract_pdf_text, parse_cv_attachment
from career_forge.services.cv_data import remove_cv_data
from career_forge.services.diagnosis_session import (
    DiagnosisSessionService,
    PostgresDiagnosisSessionStore,
    set_diagnosis_session_service,
)
from tests.privacy_support import stored_in
from tests.test_cv import _attachment_from_text

ANSWER = "Montei um app na faculdade com GitHub, estudo 6h por semana e uso tutoriais em inglês."


@pytest.fixture(autouse=True)
def postgres_stores() -> Iterator[None]:
    store = PostgresGraphRunStore()
    set_graph_run_store(store)
    set_diagnosis_session_service(
        DiagnosisSessionService(session_store=PostgresDiagnosisSessionStore(), graph_store=store),
    )
    yield
    set_diagnosis_session_service(None)


@pytest.fixture
def learner() -> str:
    return f"cv-{uuid4().hex[:12]}"


@pytest.fixture
def secret() -> str:
    return f"RAWCV{uuid4().hex[:10]}"


def start(client: TestClient, learner: str, secret: str) -> dict:
    """An interview with a résumé, up to its first questions."""
    cv = _attachment_from_text(
        f"{secret} Software Engineer, Django and Python, 4 years", filename=f"{secret}.pdf",
    )
    started = client.post(
        "/diagnosis/interview/start",
        json={
            "user_id": learner, "goal_id": "rag-engineer", "years_xp": "3-5",
            "motivation": "Quero migrar de carreira para tecnologia.", "cv": cv.model_dump(),
        },
    )
    assert started.status_code == 200, started.text
    return started.json()


def reply(client: TestClient, learner: str, turn: dict, text: str = ANSWER) -> dict:
    answers = [{"question_id": item["id"], "text": text} for item in turn["questions"]]
    response = client.post(
        f"/diagnosis/interview/{turn['session_id']}/turn",
        params={"user_id": learner}, json={"answers": answers},
    )
    assert response.status_code == 200, response.text
    return response.json()


def finish(client: TestClient, learner: str, turn: dict) -> dict:
    while turn["status"] == "asking":
        assert turn["cv_signals"] is None
        turn = reply(client, learner, turn)
    return turn


def interview(client: TestClient, learner: str, secret: str) -> dict:
    """The whole diagnosis, started with a résumé."""
    return finish(client, learner, start(client, learner, secret))


def confirm(client: TestClient, learner: str, done: dict, signals: dict | None) -> None:
    response = client.post(
        "/diagnosis/confirm",
        json={
            "user_id": learner, "goal_id": "rag-engineer", "motivation": "Quero migrar.",
            "diagnosis": done["diagnosis"], "cv_signals": signals,
        },
    )
    assert response.status_code == 200, response.text


def test_the_file_and_its_text_are_never_stored(
    client: TestClient, learner: str, secret: str,
) -> None:
    done = interview(client, learner, secret)
    assert "Django" in done["cv_signals"]["skills"]
    assert "Software Engineer" in done["cv_signals"]["roles"]
    assert stored_in(secret) == []
    assert stored_in("content_base64", learner) == []


def test_only_confirmed_signals_stay(client: TestClient, learner: str, secret: str) -> None:
    done = interview(client, learner, secret)
    kept = {**done["cv_signals"], "skills": ["Python"], "roles": []}
    confirm(client, learner, done, kept)

    profile = client.get("/me/profile", params={"user_id": learner}).json()
    assert profile["intake"]["cv_signals"]["skills"] == ["Python"]
    assert "cv" not in profile["intake"]
    again = client.get(
        f"/diagnosis/interview/{done['session_id']}", params={"user_id": learner},
    ).json()
    assert again["cv_signals"] is None
    # The rejected role also fed the Judge's notes and the run records.
    assert "CV: Software Engineer" not in str(again)
    assert stored_in("CV: Software Engineer", learner) == []
    assert stored_in("CV indica background", learner) == []


def test_she_removes_what_she_had_confirmed(
    client: TestClient, learner: str, secret: str,
) -> None:
    done = interview(client, learner, secret)
    confirm(client, learner, done, done["cv_signals"])
    who = {"user_id": learner}
    held = client.get("/me/privacy/cv", params=who).json()
    assert held["waiting"] is None
    assert "Django" in held["confirmed"]["skills"]

    # Only what is already there can be kept.
    kept = {"skills": ["Python", "Invented"], "roles": [], "years_hint": None}
    saved = client.put("/me/privacy/cv", params=who, json=kept)
    assert saved.status_code == 200, saved.text
    assert saved.json()["confirmed"]["skills"] == ["Python"]
    assert saved.json()["confirmed"]["years_hint"] is None

    cleared = client.delete("/me/privacy/cv", params=who)
    assert cleared.status_code == 204
    assert client.get("/me/privacy/cv", params=who).json() == {"confirmed": None, "waiting": None}
    profile = client.get("/me/profile", params=who).json()
    assert profile["has_diagnosis"] is True
    assert profile["intake"]["cv_signals"] is None


def test_signals_of_an_unconfirmed_diagnosis_can_be_removed(
    client: TestClient, learner: str, secret: str,
) -> None:
    done = interview(client, learner, secret)
    who = {"user_id": learner}
    held = client.get("/me/privacy/cv", params=who).json()
    assert held["confirmed"] is None
    assert "Django" in held["waiting"]["skills"]
    assert client.delete("/me/privacy/cv", params=who).status_code == 204
    assert client.get("/me/privacy/cv", params=who).json()["waiting"] is None
    again = client.get(f"/diagnosis/interview/{done['session_id']}", params=who).json()
    assert again["cv_signals"] is None


def test_a_diagnosis_session_opens_only_for_its_learner(
    client: TestClient, learner: str, secret: str,
) -> None:
    done = interview(client, learner, secret)
    path = f"/diagnosis/interview/{done['session_id']}"
    other = {"user_id": f"other-{uuid4().hex[:8]}"}
    assert client.get(path, params=other).status_code == 404
    answer = {"answers": [{"question_id": "x", "text": "y"}]}
    assert client.post(f"{path}/turn", params=other, json=answer).status_code == 404


def test_a_turn_being_written_does_not_bring_back_what_she_removed(
    client: TestClient, learner: str, secret: str, monkeypatch: pytest.MonkeyPatch,
) -> None:
    turn = start(client, learner, secret)
    who = {"user_id": learner}
    execute = DiagnosisSessionService._execute_graph

    async def removed_meanwhile(self: DiagnosisSessionService, **kwargs: object) -> dict:
        output = await execute(self, **kwargs)
        with SessionLocal() as session:
            remove_cv_data(session, learner)
        return output

    with monkeypatch.context() as patch:
        patch.setattr(DiagnosisSessionService, "_execute_graph", removed_meanwhile)
        turn = reply(client, learner, turn)
    done = finish(client, learner, turn)
    assert done["cv_signals"] is None
    assert client.get("/me/privacy/cv", params=who).json() == {"confirmed": None, "waiting": None}
    assert stored_in("CV: Software Engineer", learner) == []


def test_confirming_one_diagnosis_leaves_an_open_interview_alone(
    client: TestClient, learner: str, secret: str,
) -> None:
    done = interview(client, learner, secret)
    still_open = start(client, learner, secret)
    confirm(client, learner, done, done["cv_signals"])
    held = client.get("/me/privacy/cv", params={"user_id": learner}).json()
    assert held["confirmed"] and held["waiting"]
    assert "Django" in finish(client, learner, still_open)["cv_signals"]["skills"]


def test_a_broken_file_does_not_reach_the_error_report(caplog: pytest.LogCaptureFixture) -> None:
    assert extract_pdf_text(b"%PDF-1.7 broken RAWBYTES") is None
    assert caplog.records
    # A traceback carries the bytes of the file in its frames.
    assert all(record.exc_info is None for record in caplog.records)
    assert sentry_setup._DATA_COLLECTION["stack_frame_variables"] is False


def test_a_resume_without_known_words_is_not_a_removal(
    client: TestClient, learner: str,
) -> None:
    cv = _attachment_from_text("Trabalhei numa padaria e cuidei do caixa", filename="cv.pdf")
    started = client.post(
        "/diagnosis/interview/start",
        json={
            "user_id": learner, "goal_id": "rag-engineer", "years_xp": "0-1",
            "motivation": "Quero migrar de carreira para tecnologia.", "cv": cv.model_dump(),
        },
    ).json()
    shown = [item["question"] for item in started["questions"]]
    assert shown and not set(shown) & set(PROFILE_DIMENSION_LABELS.values())
    again = client.get(
        f"/diagnosis/interview/{started['session_id']}", params={"user_id": learner},
    ).json()
    assert [item["question"] for item in again["questions"]] == shown


def test_only_questions_written_before_the_removal_lose_their_wording(
    client: TestClient, learner: str, secret: str,
) -> None:
    labels = set(PROFILE_DIMENSION_LABELS.values())
    turn = start(client, learner, secret)
    who = {"user_id": learner}
    path = f"/diagnosis/interview/{turn['session_id']}"
    assert client.delete("/me/privacy/cv", params=who).status_code == 204
    held = client.get(path, params=who).json()
    assert {item["question"] for item in held["questions"]} <= labels
    later = reply(client, learner, held, "Ainda não sei.")
    assert later["status"] == "asking"
    assert not {item["question"] for item in later["questions"]} & labels
    # Asking again to remove what is already gone does not touch the new question.
    assert client.delete("/me/privacy/cv", params=who).status_code == 204
    assert client.get(path, params=who).json()["questions"] == later["questions"]


def test_the_name_of_the_file_is_not_logged(caplog: pytest.LogCaptureFixture, secret: str) -> None:
    broken = _attachment_from_text("x", filename=f"{secret}.pdf").model_copy(
        update={"content_base64": "bm90IGEgcGRm"},
    )
    assert parse_cv_attachment(broken).parse_ok is False
    assert caplog.records and secret not in caplog.text
