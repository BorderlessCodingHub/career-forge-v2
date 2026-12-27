"""Mentor reply — the model when configured, else the facts themselves (LABS01-251)."""

from __future__ import annotations

import logging

from pydantic import BaseModel, Field

from career_forge.ai.llm.client import StructuredToolClient
from career_forge.ai.llm.model_chat import ModelGatewayKeyMissing
from career_forge.ai.prompts.assistants import MENTOR_SYSTEM
from career_forge.ai.tools.tutor_llm import format_history
from career_forge.ai.tracing import LlmTraceContext
from career_forge.learner_text import MENTOR_FIELDS, with_learner_instruction
from career_forge.schemas.assistant import ChatMessage
from career_forge.schemas.mentor import MentorContextSnapshot
from career_forge.services.forge_locale import is_portuguese

logger = logging.getLogger(__name__)


class MentorReplyDraft(BaseModel):
    reply: str = Field(min_length=1)


def mentor_system(locale: str | None) -> str:
    return with_learner_instruction(MENTOR_SYSTEM, locale, MENTOR_FIELDS)


def _facts(context: MentorContextSnapshot) -> str:
    lines = [
        f"Roadmap: {context.roadmap_title}",
        f"Official assessments: {context.validation_count}",
        f"Next skill: {context.next_title or 'none left'}",
    ]
    if context.skills:
        lines.append("Skills and status, in order: " + "; ".join(context.skills))
    lines += [
        f"Review suggested: {item.node_title}. Latest official attempt "
        f"{item.score}/100. Gaps: {'; '.join(item.gaps) or 'none recorded'}"
        for item in context.suggestions
    ]
    if context.recent_gaps:
        lines.append("Recent gaps: " + "; ".join(context.recent_gaps))
    if context.recent_strengths:
        lines.append("Recent strengths: " + "; ".join(context.recent_strengths))
    if context.last_validation_feedback:
        lines.append(f"Latest feedback: {context.last_validation_feedback}")
    return "\n".join(lines)


def _fallback(context: MentorContextSnapshot, locale: str | None) -> str:
    """The recorded facts, with no claim to have understood the question."""
    portuguese = is_portuguese(locale)
    parts: list[str] = []
    if context.suggestions:
        review = context.suggestions[0]
        score = f"{review.score}/100" if review.score is not None else None
        if portuguese:
            why = f" A última avaliação oficial ficou em {score}." if score else ""
            parts.append(f"Sugiro revisar {review.node_title}.{why}")
        else:
            why = f" The latest official assessment scored {score}." if score else ""
            parts.append(f"I suggest reviewing {review.node_title}.{why}")
    elif not context.validation_count:
        parts.append(
            "Ainda não há avaliações oficiais nesta trilha."
            if portuguese
            else "There are no official assessments on this Roadmap yet."
        )
    gaps = (context.suggestions[0].gaps if context.suggestions else []) or context.recent_gaps
    if gaps:
        parts.append(
            f"Ponto a reforçar: {gaps[0]}." if portuguese else f"Point to strengthen: {gaps[0]}."
        )
    if context.next_title:
        parts.append(
            f"A próxima habilidade da trilha é {context.next_title}."
            if portuguese
            else f"The next skill on your Roadmap is {context.next_title}."
        )
    return " ".join(parts) or (
        "Você concluiu as habilidades desta trilha."
        if portuguese
        else "You have finished the skills on this Roadmap."
    )


def generate_mentor_reply(
    *,
    message: str,
    history: list[ChatMessage],
    context: MentorContextSnapshot,
    trace: LlmTraceContext | None = None,
    locale: str | None = None,
) -> str:
    try:
        client = StructuredToolClient(
            model_env="MENTOR_MODEL", default_model="gpt-5.4-mini", temperature=0.3,
        )
    except ModelGatewayKeyMissing:
        raise
    except RuntimeError:
        return _fallback(context, locale)
    try:
        draft = client.invoke(
            system=mentor_system(locale),
            user=(
                f"{_facts(context)}{format_history(history)}\n\n"
                f"## Learner question\n{message}\n\nAnswer now."
            ),
            schema=MentorReplyDraft,
            trace=trace,
        )
    except Exception:
        logger.warning("mentor model call failed", exc_info=True)
        return _fallback(context, locale)
    return draft.reply.strip()
