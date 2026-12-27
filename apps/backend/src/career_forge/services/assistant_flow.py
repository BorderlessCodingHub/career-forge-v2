"""One turn with the Tutor or the Mentor, through GraphExecutor (LABS01-251)."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.ai.executor import get_graph_executor
from career_forge.ai.run import GraphRun, GraphRunResult, get_graph_run_store, unwrap_graph_output
from career_forge.ai.tracing import with_trace_input
from career_forge.db.models.study import StudyEvidence
from career_forge.errors import NotFoundError
from career_forge.schemas.mentor import MentorRequest, MentorResponse, MentorRunResponse
from career_forge.schemas.tutor import TutorRequest, TutorResponse, TutorRunResponse
from career_forge.services.conversations import recent_messages, record_exchange
from career_forge.services.learner_locale import account_output_locale
from career_forge.services.mentor import load_mentor_context
from career_forge.services.open_assessments import require_assistance
from career_forge.services.provider_switch import stamp_run_provider
from career_forge.services.roadmap import learner_roadmap
from career_forge.services.tutor import load_tutor_context
from career_forge.services.validation import AssessmentTarget, find_target


async def _run(db: Session, graph_name: str, user_id: str, payload: dict[str, Any]) -> GraphRun:
    """Execute, then keep the audit record without a word of the conversation.

    The conversation and the evidence have their own rows, which the learner can
    delete. A second copy here would survive that.
    """
    run = with_trace_input(
        stamp_run_provider(
            GraphRun(
                graph_name=graph_name,
                user_id=user_id,
                input={**payload, "output_locale": account_output_locale(user_id, db)},
            ),
            db,
        ),
    )
    try:
        result = await get_graph_executor().execute(run, stream=False)
        assert isinstance(result, GraphRunResult)
        return result.run.model_copy()
    finally:
        run.input = {"user_id": user_id, "help": payload.get("help")}
        run.output, run.raw_events, run.normalized_events = None, [], []
        get_graph_run_store().save(run)


def _picked_evidence(
    session: Session, target: AssessmentTarget, ids: list[uuid.UUID],
) -> list[dict[str, str]]:
    if not ids:
        return []
    found = session.scalars(
        select(StudyEvidence).where(
            *target.on.owns(StudyEvidence),
            StudyEvidence.skill_node_id == target.node.node_id,
            StudyEvidence.id.in_(ids),
        ),
    ).all()
    if len(found) != len(set(ids)):
        raise NotFoundError("Evidence not found")
    return [{"kind": row.kind, "title": row.title, "body": row.body} for row in found]


async def ask_tutor(db: Session, body: TutorRequest) -> TutorRunResponse:
    target = find_target(db, body.user_id, body.node_id, body.roadmap_id)
    require_assistance(db, target.on)
    run = await _run(
        db,
        "tutor",
        body.user_id,
        {
            **body.model_dump(mode="json"),
            "history": [
                item.model_dump() for item in recent_messages(db, target.on, "tutor", body.node_id)
            ],
            "evidence": _picked_evidence(db, target, body.evidence_ids),
            "context_snapshot": load_tutor_context(db, body.user_id, target).model_dump(),
        },
    )
    tutor = unwrap_graph_output(run.output, TutorResponse)
    record_exchange(
        db, target.on, "tutor", body.node_id, question=body.message, reply=tutor.reply,
    )
    return TutorRunResponse(run_id=run.id, status=run.status, tutor=tutor)


async def ask_mentor(db: Session, body: MentorRequest) -> MentorRunResponse:
    on = learner_roadmap(db, body.user_id, body.roadmap_id)
    require_assistance(db, on)
    run = await _run(
        db,
        "mentor",
        body.user_id,
        {
            **body.model_dump(mode="json"),
            "history": [item.model_dump() for item in recent_messages(db, on, "mentor")],
            "context_snapshot": load_mentor_context(db, on).model_dump(mode="json"),
        },
    )
    mentor = unwrap_graph_output(run.output, MentorResponse)
    record_exchange(db, on, "mentor", None, question=body.message, reply=mentor.reply)
    return MentorRunResponse(run_id=run.id, status=run.status, mentor=mentor)
