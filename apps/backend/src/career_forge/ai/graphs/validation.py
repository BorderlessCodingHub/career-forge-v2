"""Validation graph — grades an official attempt by criterion (HAC-10, LABS01-251)."""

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
from career_forge.ai.tools.assessment_evaluator import EvaluationRequest, evaluate_attempt
from career_forge.ai.tracing import LlmTraceContext, parse_trace_from_input
from career_forge.schemas.common import ValidationStatus
from career_forge.schemas.validation import (
    PASS_THRESHOLD,
    AssessmentInput,
    CriterionScore,
    ValidationRequest,
    ValidationResponse,
)
from career_forge.services.forge_locale import is_portuguese


def build_validation_response(
    payload: ValidationRequest, trace: LlmTraceContext | None = None,
) -> ValidationResponse:
    """Grade by criterion, then apply the cutoff. The model never sees it."""
    request = AssessmentInput.model_validate(payload.model_dump())
    if len(request.rubric) < len(request.answers):
        request.rubric = [answer.question_id for answer in request.answers]
    draft = evaluate_attempt(EvaluationRequest(payload=request, trace=trace))
    criteria = [
        CriterionScore(criterion=criterion, **item.model_dump())
        for criterion, item in zip(request.rubric, draft.criteria, strict=False)
    ]
    score = sum(item.score for item in criteria) // len(criteria)
    status = ValidationStatus.APROVADO if score >= PASS_THRESHOLD else ValidationStatus.REVISAR
    if is_portuguese(request.locale):
        lead, gaps, strengths = "Para o mentor", "Lacunas", "Pontos fortes"
        grade = f"nota {score}/100"
    else:
        lead, gaps, strengths = "For the mentor", "Gaps", "Strengths"
        grade = f"score {score}/100"
    summary = f"{lead}: {request.node_title}, {grade}. "
    if draft.gaps:
        summary += f"{gaps}: {'; '.join(draft.gaps[:2])}. "
    if draft.strengths:
        summary += f"{strengths}: {draft.strengths[0]}. "
    return ValidationResponse(
        score=score,
        status=status,
        criteria=criteria,
        strengths=draft.strengths[:3],
        gaps=draft.gaps[:3],
        next_action=draft.next_action,
        mentor_summary=summary + draft.next_action,
    )


class ValidationGraphRunnable:
    """GraphRunnable that maps interview answers → ValidationResponse."""

    graph_name = "validation"

    async def astream_events(
        self,
        input_data: dict[str, Any],
        *,
        version: str = "v2",
        config: Any | None = None,
    ) -> AsyncIterator[LangChainStreamEvent]:
        del version, config
        payload = AssessmentInput.model_validate(input_data)
        run_id = new_run_id()

        yield emit_chain_start(self.graph_name, run_id)

        yield emit_chain_stream(
            "evaluate_rubric",
            run_id,
            {
                "type": "progress",
                "step": "evaluate_rubric",
                "message": f"Evaluating evidence for {payload.node_title}",
            },
        )

        result = await asyncio.to_thread(
            build_validation_response, payload, parse_trace_from_input(input_data),
        )
        output = result.model_dump()
        yield emit_chain_end(
            self.graph_name,
            run_id,
            output=output,
            input_data=input_data,
        )


def build_validation_graph() -> ValidationGraphRunnable:
    """Return configured validation graph runnable."""
    return ValidationGraphRunnable()
