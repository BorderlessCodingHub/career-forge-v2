"""Express diagnosis over HTTP: one essential question at most, then the same profile."""

from __future__ import annotations

import json

import pytest

from career_forge.ai.llm.diagnosis_interview import (
    reset_diagnosis_interview_llm,
    set_diagnosis_interview_llm,
)
from career_forge.schemas.diagnosis_interview import PROFILE_DIMENSION_KEYS, InterviewQuestion
from career_forge.services.diagnosis_session import (
    DiagnosisSessionService,
    InMemoryDiagnosisSessionStore,
    set_diagnosis_session_service,
)
from tests.mocks.diagnosis_interview_llm import MockDiagnosisInterviewLlm

EXPRESS = {
    "goal_id": "rag-engineer",
    "motivation": "Quero um assistente que responda com base nos documentos da equipe.",
    "years_xp": "1-3",
    "weekly_hours": 6,
    "mode": "express",
}


class ExpressLlm(MockDiagnosisInterviewLlm):
    """Asks for what she has built only when the goal does not say it."""

    async def clarify_essential(self, belief, intake, *, locale=None):  # noqa: ANN001
        if "Já publiquei" in intake.motivation:
            return None
        return InterviewQuestion(
            id="q-x1",
            topic="Prova prática",
            rubric_key="hands_on_proof",
            question="O que você já construiu com busca ou documentos?",
            example_of_answer="Um protótipo que consulta PDFs.",
        )


@pytest.fixture(autouse=True)
def express_env() -> None:
    set_diagnosis_interview_llm(ExpressLlm())
    set_diagnosis_session_service(
        DiagnosisSessionService(session_store=InMemoryDiagnosisSessionStore()),
    )
    yield
    reset_diagnosis_interview_llm()
    set_diagnosis_session_service(None)


def test_a_complete_express_intake_goes_straight_to_the_profile(client) -> None:
    body = {**EXPRESS, "motivation": "Já publiquei um RAG interno e quero avaliar as respostas."}
    payload = client.post("/diagnosis/interview/start", json=body).json()

    assert payload["status"] == "complete"
    assert payload["questions"] == []
    assert payload["diagnosis"]["profile"]["track_id"] == "rag-engineer-beginner"
    assert [item["rubric_key"] for item in payload["mapping_progress"]] == list(PROFILE_DIMENSION_KEYS)


def test_express_asks_one_essential_question_and_no_more(client) -> None:
    start = client.post("/diagnosis/interview/start", json=EXPRESS).json()
    assert start["status"] == "asking"
    assert start["mode"] == "express"
    assert [question["id"] for question in start["questions"]] == ["q-x1"]

    resumed = client.get(f"/diagnosis/interview/{start['session_id']}").json()
    assert resumed["mode"] == "express"

    done = client.post(
        f"/diagnosis/interview/{start['session_id']}/turn",
        json={"answers": [{"question_id": "q-x1", "text": "Nada ainda."}]},
    ).json()
    assert done["status"] == "complete"
    assert done["diagnosis"]["gaps"]


def test_the_express_stream_follows_the_same_rule(client) -> None:
    body = {**EXPRESS, "motivation": "Já publiquei um RAG interno e quero avaliar as respostas."}
    with client.stream("POST", "/diagnosis/interview/start/stream", json=body) as response:
        events = [json.loads(line[6:]) for line in response.iter_lines() if line.startswith("data: ")]
    output = next(event["output"] for event in events if event["type"] == "graph_complete")
    assert output["status"] == "complete"
    assert output["questions"] == []


def test_without_a_mode_the_personalized_interview_is_unchanged(client) -> None:
    body = {key: value for key, value in EXPRESS.items() if key not in ("mode", "weekly_hours")}
    start = client.post("/diagnosis/interview/start", json=body).json()
    assert start["mode"] == "personalized"
    assert [question["id"] for question in start["questions"]] == ["q-r1-1"]

    second = client.post(
        f"/diagnosis/interview/{start['session_id']}/turn",
        json={"answers": [{"question_id": "q-r1-1", "text": "Montei um app pequeno."}]},
    ).json()
    assert second["status"] == "asking"
    assert second["round_count"] == 2


def test_express_needs_the_hours_she_has(client) -> None:
    body = {key: value for key, value in EXPRESS.items() if key != "weekly_hours"}
    assert client.post("/diagnosis/interview/start", json=body).status_code == 422
    assert client.post("/diagnosis/interview/start", json={**EXPRESS, "weekly_hours": 0}).status_code == 422


def test_the_hours_she_confirmed_come_back_with_her_profile(client) -> None:
    done = client.post(
        "/diagnosis/interview/start",
        json={**EXPRESS, "motivation": "Já publiquei um RAG interno e quero avaliar as respostas."},
    ).json()
    confirmed = client.post(
        "/diagnosis/confirm",
        json={
            "user_id": "express-hours",
            "diagnosis": done["diagnosis"],
            "goal_id": "rag-engineer",
            "motivation": EXPRESS["motivation"],
            "years_xp": "1-3",
            "weekly_hours": 6,
        },
    )
    assert confirmed.status_code == 200, confirmed.text
    assert client.get("/me/profile", params={"user_id": "express-hours"}).json()["intake"]["weekly_hours"] == 6
