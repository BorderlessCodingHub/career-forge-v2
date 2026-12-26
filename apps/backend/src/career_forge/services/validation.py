"""Official assessments — what is asked and against which criteria (HAC-10, LABS01-251).

Two modalities count toward mastery. The interview asks about the Node's own
criteria. The challenge asks for one of its practice tasks, solved, justified
and verified. The free mock interview lives in ``services/mock_interview``.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.repositories.user import ensure_user
from career_forge.errors import BadRequestError, NodeNotFoundError
from career_forge.schemas.roadmap import RoadmapNode, RoadmapResponse
from career_forge.schemas.validation import (
    AssessmentInput,
    Modality,
    ValidationQuestion,
    ValidationQuestionsResponse,
    ValidationRequest,
)
from career_forge.services.assessment_rubric import QUESTION_LABELS, question_shells
from career_forge.services.forge_locale import is_portuguese
from career_forge.services.learner_locale import account_output_locale
from career_forge.services.roadmap import (
    find_artifact,
    get_user_roadmap,
    resolve_skill_node_catalog_entry,
)

_CRITERIA = 3

_CHALLENGE = (
    (
        "solution",
        "Delivers a working solution: {outcome}",
        "Build it: {outcome}. Paste the code, configuration or document you produced.",
    ),
    (
        "decision",
        "Justifies the main decision and what it costs",
        "Which decision mattered most in your solution, and what did you give up?",
    ),
    (
        "verification",
        "Verifies the solution, including a case that fails",
        "How did you check that it works? Show the test, its output and one case that fails.",
    ),
)
_CHALLENGE_PT = (
    (
        "solution",
        "Entrega uma solução que funciona: {outcome}",
        "Construa: {outcome}. Cole o código, a configuração ou o documento que você produziu.",
    ),
    (
        "decision",
        "Justifica a decisão principal e o que ela custa",
        "Qual decisão mais pesou na sua solução e do que você abriu mão?",
    ),
    (
        "verification",
        "Verifica a solução, inclusive com um caso que falha",
        "Como você conferiu que funciona? Mostre o teste, a saída e um caso que falha.",
    ),
)


@dataclass(frozen=True)
class AssessmentTarget:
    """One Node on one of the learner's Roadmaps."""

    artifact: ForgeArtifact | None
    roadmap: RoadmapResponse
    node: RoadmapNode


def _criteria(node: dict[str, Any], *, portuguese: bool) -> list[str]:
    """Three criteria of this skill: its rubric, then its outcomes."""
    found: list[str] = []
    for text in [*(node.get("rubric") or []), *(node.get("outcomes") or [])]:
        if text and text not in found:
            found.append(text)
    generic = (
        f"Demonstrar domínio prático de {node['title']}"
        if portuguese
        else f"Demonstrate practical mastery of {node['title']}"
    )
    return [*found, *[generic] * _CRITERIA][:_CRITERIA]


def _interview(node: dict[str, Any], locale: str | None) -> list[ValidationQuestion]:
    templates, hints = question_shells(locale)
    criteria = _criteria(node, portuguese=is_portuguese(locale))
    return [
        ValidationQuestion(
            id=f"{node['id']}-q{index + 1}",
            index=index + 1,
            label=label,
            prompt=templates[index].format(criterion=criteria[index].rstrip(".")),
            hint=hints.get(label),
            rubric_criterion=criteria[index],
        )
        for index, label in enumerate(QUESTION_LABELS)
    ]


def _challenge(
    node: dict[str, Any], tasks: list[dict[str, Any]], locale: str | None,
) -> tuple[str, list[ValidationQuestion]]:
    task = next(
        (item for item in tasks if item.get("outcome") and item.get("source") != "gap"), {},
    )
    portuguese = is_portuguese(locale)
    outcome = str(task.get("outcome") or _criteria(node, portuguese=portuguese)[0]).rstrip(".")
    questions = [
        ValidationQuestion(
            id=f"{node['id']}-c{index + 1}",
            index=index + 1,
            label=label,
            prompt=prompt.format(outcome=outcome),
            rubric_criterion=criterion.format(outcome=outcome),
        )
        for index, (label, criterion, prompt) in enumerate(
            _CHALLENGE_PT if portuguese else _CHALLENGE,
        )
    ]
    return str(task.get("title") or node["title"]), questions


def build_validation_questions(
    node_id: str,
    session: Session | None = None,
    *,
    locale: str | None = None,
    modality: Modality = "interview",
    target: AssessmentTarget | None = None,
) -> ValidationQuestionsResponse:
    """The three questions of one attempt. The same input gives the same questions."""
    tasks: list[dict[str, Any]] = []
    if target is None:
        node = resolve_skill_node_catalog_entry(session, node_id)
    else:
        # The learner's own Roadmap first. The shared catalog row of a generated
        # Node may hold another learner's version of it.
        on_roadmap = target.node
        tasks = on_roadmap.tasks
        node = {**on_roadmap.model_dump(), "id": node_id}
        if not (on_roadmap.rubric or on_roadmap.outcomes):
            try:
                shared = resolve_skill_node_catalog_entry(session, node_id)
                node |= {"rubric": shared.get("rubric"), "outcomes": shared.get("outcomes")}
            except ValueError:
                pass
    brief: str | None = None
    if modality == "challenge":
        brief, questions = _challenge(node, tasks, locale)
    else:
        questions = _interview(node, locale)
    return ValidationQuestionsResponse(
        node_id=node_id,
        node_title=node["title"],
        node_icon=node.get("icon") or "code",
        roadmap_id=target.artifact.public_id if target and target.artifact else None,
        modality=modality,
        brief=brief,
        questions=questions,
    )


def find_target(
    session: Session, user_id: str, node_id: str, roadmap_id: uuid.UUID | None = None,
) -> AssessmentTarget:
    user = ensure_user(session, user_id)
    artifact = find_artifact(session, user, roadmap_id)
    roadmap = get_user_roadmap(session, user_id, artifact=artifact)
    node = next((item for item in roadmap.nodes if item.node_id == node_id), None)
    if node is None:
        raise NodeNotFoundError(f"Unknown skill node: {node_id}")
    return AssessmentTarget(artifact=artifact, roadmap=roadmap, node=node)


def prepare_attempt(
    session: Session, body: ValidationRequest, target: AssessmentTarget,
) -> AssessmentInput:
    """Pair the answers with the server's own questions and criteria."""
    locale = account_output_locale(body.user_id, session)
    asked = build_validation_questions(
        body.node_id, session, locale=locale, modality=body.modality, target=target,
    )
    answers = {answer.question_id: answer for answer in body.answers}
    if set(answers) != {question.id for question in asked.questions}:
        raise BadRequestError("The answers do not match this assessment's questions")
    return AssessmentInput(
        user_id=body.user_id,
        node_id=body.node_id,
        node_title=asked.node_title,
        roadmap_id=asked.roadmap_id,
        modality=body.modality,
        brief=asked.brief,
        locale=locale,
        rubric=[question.rubric_criterion for question in asked.questions],
        prompts=[question.prompt for question in asked.questions],
        answers=[answers[question.id] for question in asked.questions],
    )
