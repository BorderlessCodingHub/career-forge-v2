"""Tutor grounding — one Node of one Roadmap (HAC-71, LABS01-251)."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from career_forge.ai.tools.tutor_llm import generate_tutor_reply
from career_forge.ai.tracing import LlmTraceContext
from career_forge.schemas.assistant import ChatMessage
from career_forge.schemas.tutor import (
    TutorContext,
    TutorReference,
    TutorRequest,
    TutorResponse,
)
from career_forge.services.mock_interview_context import build_mock_interview_context
from career_forge.services.validation import AssessmentTarget


def load_tutor_context(session: Session, user_id: str, target: AssessmentTarget) -> TutorContext:
    """Exercises, concepts, References and open gaps of this Node on this Roadmap."""
    node = target.node
    try:
        study_block, _ = build_mock_interview_context(
            session,
            user_id=user_id,
            node_id=node.node_id,
            roadmap_id=target.artifact.public_id if target.artifact else None,
        )
    except ValueError:
        # Not in the catalog. Her own Node still grounds the answer.
        study_block = {"references": node.references}
    return TutorContext(
        node_id=node.node_id,
        node_title=node.title,
        exercises=[str(task["outcome"]) for task in node.tasks if task.get("outcome")],
        key_concepts=list(study_block.get("key_concepts") or []),
        references=[
            TutorReference(title=str(ref.get("title") or "Reference"), url=ref.get("url"))
            for ref in study_block.get("references") or []
        ],
        open_gaps=list(study_block.get("open_gaps") or []),
    )


def build_tutor_response(
    payload: TutorRequest,
    context: TutorContext,
    *,
    history: list[ChatMessage] | None = None,
    evidence: list[dict[str, Any]] | None = None,
    trace: LlmTraceContext | None = None,
    locale: str | None = None,
) -> TutorResponse:
    """Grounded reply at the level of help she chose."""
    draft = generate_tutor_reply(
        message=payload.message,
        help_level=payload.help,
        history=history or [],
        evidence=evidence or [],
        context=context,
        trace=trace,
        locale=locale,
    )
    return TutorResponse(
        reply=draft.reply.strip(),
        help=payload.help,
        references=[ref.title for ref in context.references][:3],
        used_concepts=draft.used_concepts or context.key_concepts[:4],
        context=context,
    )
