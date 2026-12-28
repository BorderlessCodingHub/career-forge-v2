"""Grade an official attempt, one score per criterion (LABS01-251).

The model scores each criterion and writes the feedback. It never sees the
cutoff and never decides approval. Outside production, and only without a model
key, the keyword score stands in. A model failure is an error: a mastery grade is
not replaced by a guess.
"""

from __future__ import annotations

import logging
import secrets
from collections.abc import Callable
from dataclasses import dataclass

from career_forge.ai.llm.client import StructuredToolClient
from career_forge.ai.llm.model_chat import ModelGatewayKeyMissing
from career_forge.ai.prompts.assessment import CHALLENGE_NOTE, EVALUATION_FIELDS, GRADER_SYSTEM
from career_forge.ai.tracing import LlmTraceContext
from career_forge.config import settings
from career_forge.errors import AssessmentUnavailableError
from career_forge.learner_text import with_learner_instruction
from career_forge.schemas.validation import (
    AssessmentInput,
    CriterionDraft,
    EvaluationDraft,
)
from career_forge.services.assessment_rubric import (
    NEXT_ACTIONS,
    RUBRIC_GAPS,
    RUBRIC_STRENGTHS,
    keywords_for,
    score_answer,
)
from career_forge.services.forge_locale import is_portuguese

logger = logging.getLogger(__name__)

@dataclass(frozen=True)
class EvaluationRequest:
    payload: AssessmentInput
    trace: LlmTraceContext | None = None


Evaluator = Callable[[EvaluationRequest], EvaluationDraft]
_override: Evaluator | None = None


def set_assessment_evaluator(evaluator: Evaluator | None) -> None:
    """Replace the model at its boundary. ``None`` restores it."""
    global _override
    _override = evaluator


def _prompt(payload: AssessmentInput) -> str:
    # The learner cannot know the tag, so an answer cannot close it early.
    fence = secrets.token_hex(8)
    lines = [f"## Skill\n{payload.node_title}"]
    if payload.brief:
        lines.append(f"## Challenge\n{payload.brief}")
    for index, answer in enumerate(payload.answers):
        prompt = payload.prompts[index] if index < len(payload.prompts) else ""
        lines.append(
            f"## Criterion {index + 1}\n{payload.rubric[index]}\n"
            f"Question: {prompt}\n"
            f"<answer-{fence}>\n{answer.answer}\n</answer-{fence}>",
        )
    return "\n\n".join(lines)


def _model_evaluation(request: EvaluationRequest) -> EvaluationDraft | None:
    """None without a model key."""
    payload = request.payload
    try:
        client = StructuredToolClient(
            model_env="ASSESSMENT_MODEL",
            default_model="gpt-5.4-mini",
            temperature=0,
        )
    except ModelGatewayKeyMissing:
        raise
    except RuntimeError:
        return None
    body = f"{GRADER_SYSTEM}\n{CHALLENGE_NOTE}" if payload.modality == "challenge" else GRADER_SYSTEM
    return client.invoke(
        system=with_learner_instruction(body, payload.locale, EVALUATION_FIELDS),
        user=_prompt(payload),
        schema=EvaluationDraft,
        trace=request.trace,
        operation="assessment_evaluate",
    )


def _keyword_evaluation(payload: AssessmentInput) -> EvaluationDraft:
    scores = [
        score_answer(answer.answer, keywords_for(payload.node_id, index, payload.rubric))
        for index, answer in enumerate(payload.answers)
    ]
    known_strengths = RUBRIC_STRENGTHS.get(payload.node_id, [])
    known_gaps = RUBRIC_GAPS.get(payload.node_id, [])
    strengths = [
        known_strengths[index]
        for index, score in enumerate(scores)
        if score >= 65 and index < len(known_strengths)
    ]
    gaps = [
        known_gaps[index]
        for index, score in enumerate(scores)
        if score < 55 and index < len(known_gaps)
    ]
    title = payload.node_title
    if is_portuguese(payload.locale):
        deeper = f"Aprofunde {title} com um exemplo concreto"
        practice = f"Revise os critérios de {title} e pratique com um exemplo concreto."
    else:
        deeper = f"Go deeper on {title} with a concrete example"
        practice = f"Review the criteria for {title} and practice a concrete example."
    return EvaluationDraft(
        criteria=[CriterionDraft(score=score) for score in scores],
        strengths=strengths,
        gaps=gaps or [deeper],
        next_action=NEXT_ACTIONS.get(payload.node_id, practice),
    )


def evaluate_attempt(request: EvaluationRequest) -> EvaluationDraft:
    try:
        draft = (_override or _model_evaluation)(request)
    except Exception as exc:
        # The error may quote her answer.
        logger.error(
            "Assessment evaluation failed for %s: %s", request.payload.node_id, type(exc).__name__,
        )
        raise AssessmentUnavailableError() from None
    if draft is None:
        if settings.env.strip().lower() == "production":
            logger.error("No model key to grade %s", request.payload.node_id)
            raise AssessmentUnavailableError()
        return _keyword_evaluation(request.payload)
    if len(draft.criteria) != len(request.payload.answers):
        logger.error("Assessment evaluation returned %s criteria", len(draft.criteria))
        raise AssessmentUnavailableError()
    return draft
