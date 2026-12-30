"""Contextual mentor agent — HAC-13 (GraphExecutor path)."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from typing import Any

from career_forge.ai.streaming.langchain_events import (
    LangChainStreamEvent,
    emit_chain_end,
    emit_chain_start,
    emit_chain_stream,
    new_run_id,
)
from career_forge.ai.tracing import require_trace_from_input
from career_forge.schemas.assistant import ChatMessage
from career_forge.schemas.mentor import MentorContextSnapshot, MentorRequest
from career_forge.services.mentor import build_mentor_response


class MentorAgentRunnable:
    """Agent runnable that maps learner context + message → MentorResponse."""

    graph_name = "mentor"

    async def astream_events(
        self,
        input_data: dict[str, Any],
        *,
        version: str = "v2",
        config: Any | None = None,
    ) -> AsyncIterator[LangChainStreamEvent]:
        del version, config
        payload = MentorRequest.model_validate(input_data)
        context_raw = input_data.get("context_snapshot") or {}
        context = MentorContextSnapshot.model_validate(context_raw)
        raw_locale = input_data.get("output_locale")
        locale = raw_locale if isinstance(raw_locale, str) else None
        run_id = new_run_id()

        yield emit_chain_start(self.graph_name, run_id)

        yield emit_chain_stream(
            "compose_reply",
            run_id,
            {
                "type": "progress",
                "step": "compose_reply",
                "message": f"Consulting memory for {context.roadmap_title or 'trail'}",
            },
        )

        result = await asyncio.to_thread(
            build_mentor_response,
            payload,
            context,
            history=[ChatMessage.model_validate(m) for m in input_data.get("history") or []],
            trace=require_trace_from_input(input_data, graph_name=self.graph_name),
            locale=locale,
        )
        yield emit_chain_end(
            self.graph_name,
            run_id,
            output=result.model_dump(mode="json"),
            input_data=input_data,
        )


def build_mentor_agent() -> MentorAgentRunnable:
    """Return mentor runnable registered under name ``mentor``."""
    return MentorAgentRunnable()
