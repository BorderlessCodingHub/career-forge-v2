"""Unit tests — adaptive planning after validation (HAC-11)."""

from __future__ import annotations

from career_forge.schemas.common import ValidationStatus
from career_forge.schemas.validation import ValidationAnswer, ValidationRequest, ValidationResponse
from career_forge.services.planning import build_plan_update

WEAK_REST_ANSWERS = [
    ValidationAnswer(
        question_id="rag-grounding-q1",
        answer="REST é quando duas aplicações trocam dados. POST /users cria usuário.",
    ),
    ValidationAnswer(
        question_id="rag-grounding-q2",
        answer="Acho que POST e PUT são parecidos, não sei direito.",
    ),
    ValidationAnswer(
        question_id="rag-grounding-q3",
        answer="Retorna erro genérico quando dá ruim.",
    ),
]

SAMPLE_PAYLOAD = ValidationRequest(
    user_id="demo-ana",
    node_id="rag-grounding",
    node_title="Grounded generation",
    rubric=[
        "Lista endpoints CRUD para um recurso",
        "Explica idempotência de PUT vs POST",
        "Descreve estrutura de erro JSON consistente",
    ],
    answers=WEAK_REST_ANSWERS,
)


def _failed_validation() -> ValidationResponse:
    return ValidationResponse(
        score=48,
        status=ValidationStatus.REVISAR,
        strengths=["Demonstra esforço"],
        gaps=["Endpoints CRUD incompletos ou genéricos"],
        next_action="Revise endpoints CRUD, idempotência PUT vs POST e contrato JSON de erros.",
        mentor_summary="Falhou validação REST.",
    )


def _passed_validation() -> ValidationResponse:
    return ValidationResponse(
        score=82,
        status=ValidationStatus.APROVADO,
        strengths=["Lista endpoints REST para um recurso"],
        gaps=["Aprofunde com exemplos reais"],
        next_action="Avance para autenticação JWT.",
        mentor_summary="Aprovado em REST.",
    )


class TestPlanUpdate:
    def test_build_plan_update_for_failure(self) -> None:
        plan = build_plan_update("rag-grounding", "Grounded generation", _failed_validation())
        assert plan.today_focus.node_id == "rag-grounding"
        assert plan.today_focus.duration_minutes == 45
        assert "Grounded generation" in plan.next_mission

    def test_build_plan_update_for_pass(self) -> None:
        plan = build_plan_update("rag-grounding", "Grounded generation", _passed_validation())
        assert plan.today_focus.duration_minutes == 30


def test_post_validation_returns_adaptive_payload(client) -> None:
    asked = client.get("/validation/questions", params={"user_id": SAMPLE_PAYLOAD.user_id, "node_id": SAMPLE_PAYLOAD.node_id})
    response = client.post(
        "/validation",
        json=SAMPLE_PAYLOAD.model_dump() | {"attempt_id": asked.json()["attempt_id"]},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["plan_update"] is not None
    assert payload["roadmap"] is not None
    revisar_nodes = [
        node["status"]
        for node in payload["roadmap"]["nodes"]
        if node["node_id"] == "rag-grounding"
    ]
    # Locked when the learner fails it before its prerequisites.
    assert revisar_nodes in (["revisar"], ["bloqueado"])
