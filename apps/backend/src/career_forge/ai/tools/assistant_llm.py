"""What Tutor and Mentor share when they call the model."""

from __future__ import annotations

import logging
from typing import TypeVar

from pydantic import BaseModel

from career_forge.ai.llm.client import StructuredToolClient
from career_forge.ai.llm.model_chat import ModelGatewayKeyMissing
from career_forge.ai.tracing import LlmTraceContext
from career_forge.schemas.assistant import ChatMessage

logger = logging.getLogger(__name__)
Draft = TypeVar("Draft", bound=BaseModel)


def format_history(history: list[ChatMessage]) -> str:
    if not history:
        return ""
    turns = [f"{m.role}: {m.content}" for m in history]
    return "\n\n## Prior conversation\n" + "\n".join(turns)


def draft_reply(
    schema: type[Draft],
    *,
    model_env: str,
    system: str,
    user: str,
    trace: LlmTraceContext | None = None,
) -> Draft | None:
    """The model's draft. None without a model key, or when the call fails."""
    try:
        client = StructuredToolClient(
            model_env=model_env, default_model="gpt-5.4-mini", temperature=0.3,
        )
    except ModelGatewayKeyMissing:
        raise
    except RuntimeError:
        return None
    try:
        return client.invoke(system=system, user=user, schema=schema, trace=trace)
    except Exception:
        logger.warning("%s call failed", model_env, exc_info=True)
        return None
