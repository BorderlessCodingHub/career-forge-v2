"""LLM chapter tutor + deterministic fallback (HAC-71).

Grounds answers in the chapter's key_concepts + references and the learner's open
gaps. Falls back to a deterministic, still-grounded reply when no API key is set.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from career_forge.ai.llm.client import StructuredToolClient
from career_forge.ai.llm.model_chat import ModelGatewayKeyMissing
from career_forge.ai.prompts.assistants import HELP_LEVELS, TUTOR_SYSTEM
from career_forge.ai.tracing import LlmTraceContext
from career_forge.schemas.assistant import ChatMessage
from career_forge.schemas.tutor import HelpLevel, TutorContext
from career_forge.services.forge_locale import is_portuguese
from career_forge.learner_text import TUTOR_FIELDS, with_learner_instruction

def tutor_system(locale: str | None, help_level: HelpLevel = "hint") -> str:
    """English tutor body, the level of help, and the locale instruction."""
    body = f"{TUTOR_SYSTEM}\n{HELP_LEVELS[help_level]}"
    return with_learner_instruction(body, locale, TUTOR_FIELDS)


class TutorReplyDraft(BaseModel):
    reply: str = Field(min_length=1)
    used_concepts: list[str] = Field(default_factory=list)


def _format_context(context: TutorContext) -> str:
    lines = [f"Chapter: {context.node_title or context.node_id or 'trail'}"]
    if context.exercises:
        lines.append("Exercises: " + "; ".join(context.exercises))
    if context.key_concepts:
        lines.append("Chapter key concepts: " + "; ".join(context.key_concepts))
    if context.references:
        lines.append("Official references:")
        for ref in context.references:
            lines.append(f"- {ref.title}" + (f" ({ref.url})" if ref.url else ""))
    if context.open_gaps:
        lines.append("Learner open gaps (address proactively): " + "; ".join(context.open_gaps))
    return "\n".join(lines)


def format_history(history: list[ChatMessage]) -> str:
    if not history:
        return ""
    turns = [f"{m.role}: {m.content}" for m in history]
    return "\n\n## Prior conversation\n" + "\n".join(turns)


def _format_evidence(evidence: list[dict[str, Any]]) -> str:
    if not evidence:
        return ""
    items = [f"[{item['kind']}] {item['title']}\n{item['body']}" for item in evidence]
    return "\n\n## Evidence the learner picked\n" + "\n\n".join(items)


def _fallback_reply(
    context: TutorContext,
    help_level: HelpLevel,
    *,
    locale: str | None = None,
) -> TutorReplyDraft:
    title = context.node_title or ("este capítulo" if is_portuguese(locale) else "this chapter")
    if is_portuguese(locale):
        parts = [f"Sobre {title}: vamos destrinchar a sua pergunta."]
        if context.key_concepts:
            parts.append(
                "Os conceitos centrais aqui são "
                + ", ".join(context.key_concepts[:4])
                + ". Comece relacionando a sua pergunta a eles."
            )
        if context.open_gaps:
            parts.append(f"Fique de olho na lacuna aberta: {context.open_gaps[0]}.")
        if help_level != "hint":
            asked = "a solução comentada" if help_level == "solution" else "um exemplo"
            parts.insert(0, f"Não consegui preparar {asked} agora. Tente de novo em instantes.")
        if context.references:
            parts.append(f"Referência para ir mais fundo: {context.references[0].title}.")
    else:
        parts = [f"About {title}: let's break down your question."]
        if context.key_concepts:
            parts.append(
                "The core concepts here are "
                + ", ".join(context.key_concepts[:4])
                + ". Start by relating your question to them."
            )
        if context.open_gaps:
            parts.append(f"Watch your open gap: {context.open_gaps[0]}.")
        if help_level != "hint":
            asked = "the commented solution" if help_level == "solution" else "an example"
            parts.insert(0, f"I could not prepare {asked} right now. Try again in a moment.")
        if context.references:
            parts.append(f"Reference to go deeper: {context.references[0].title}.")
    return TutorReplyDraft(reply=" ".join(parts), used_concepts=context.key_concepts[:4])


class OpenAiTutor:
    def __init__(self, *, model: str | None = None, api_key: str | None = None) -> None:
        self._client = StructuredToolClient(
            model_env="TUTOR_MODEL",
            default_model="gpt-5.4-mini",
            temperature=0.3,
            model=model,
            api_key=api_key,
        )

    def _invoke(
        self,
        *,
        message: str,
        help_level: HelpLevel,
        history: list[ChatMessage],
        evidence: list[dict[str, Any]],
        context: TutorContext,
        trace: LlmTraceContext | None = None,
        locale: str | None = None,
    ) -> TutorReplyDraft:
        system = tutor_system(locale, help_level)
        user = (
            f"{_format_context(context)}{format_history(history)}"
            f"{_format_evidence(evidence)}\n\n"
            f"## Learner question\n{message}\n\nAnswer now."
        )
        return self._client.invoke(
            system=system,
            user=user,
            schema=TutorReplyDraft,
            trace=trace,
        )


def generate_tutor_reply(
    *,
    message: str,
    history: list[ChatMessage],
    context: TutorContext,
    help_level: HelpLevel = "hint",
    evidence: list[dict[str, Any]] | None = None,
    trace: LlmTraceContext | None = None,
    locale: str | None = None,
) -> TutorReplyDraft:
    """Synchronous tutor reply — LLM when configured, else deterministic fallback."""
    try:
        tutor = OpenAiTutor()
    except ModelGatewayKeyMissing:
        raise
    except RuntimeError:
        return _fallback_reply(context, help_level, locale=locale)
    try:
        return tutor._invoke(
            message=message,
            help_level=help_level,
            history=history,
            evidence=evidence or [],
            context=context,
            trace=trace,
            locale=locale,
        )
    except Exception:
        return _fallback_reply(context, help_level, locale=locale)
