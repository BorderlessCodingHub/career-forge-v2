"""The résumé is read once. Only what she confirms stays (LABS01-251, story 28)."""

from __future__ import annotations

from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from career_forge.ai.run import set_graph_run_store
from career_forge.db.stores.postgres_graph_run import PostgresGraphRunStore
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


def interview(client: TestClient, learner: str, secret: str) -> dict:
    """The whole diagnosis, started with a résumé."""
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
    turn = started.json()
    while turn["status"] == "asking":
        assert turn["cv_signals"] is None
        answers = [{"question_id": item["id"], "text": ANSWER} for item in turn["questions"]]
        response = client.post(
            f"/diagnosis/interview/{turn['session_id']}/turn",
            params={"user_id": learner}, json={"answers": answers},
        )
        assert response.status_code == 200, response.text
        turn = response.json()
    return turn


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
    assert held["confirmed"] is True
    assert "Django" in held["signals"]["skills"]

    # Only what is already there can be kept.
    kept = {"skills": ["Python", "Invented"], "roles": [], "years_hint": None}
    saved = client.put("/me/privacy/cv", params=who, json=kept)
    assert saved.status_code == 200, saved.text
    assert saved.json()["signals"]["skills"] == ["Python"]
    assert saved.json()["signals"]["years_hint"] is None

    cleared = client.delete("/me/privacy/cv", params=who)
    assert cleared.status_code == 204
    assert client.get("/me/privacy/cv", params=who).json() == {"signals": None, "confirmed": False}
    profile = client.get("/me/profile", params=who).json()
    assert profile["has_diagnosis"] is True
    assert profile["intake"]["cv_signals"] is None


def test_signals_of_an_unconfirmed_diagnosis_can_be_removed(
    client: TestClient, learner: str, secret: str,
) -> None:
    done = interview(client, learner, secret)
    who = {"user_id": learner}
    assert client.get("/me/privacy/cv", params=who).json()["confirmed"] is False
    assert client.delete("/me/privacy/cv", params=who).status_code == 204
    assert client.get("/me/privacy/cv", params=who).json()["signals"] is None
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
