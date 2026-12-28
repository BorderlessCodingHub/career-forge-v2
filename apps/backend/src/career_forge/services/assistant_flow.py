"""One turn with the Tutor or the Mentor, through GraphExecutor (LABS01-251)."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from career_forge.ai.executor import get_graph_executor
from career_forge.ai.run import GraphRun, GraphRunResult, unwrap_graph_output
from career_forge.ai.tracing import with_trace_input
from career_forge.db.models.study import StudyEvidence
from career_forge.db.session import off_loop, off_loop_then_release
from career_forge.schemas.assistant import Assistant, Memory
from career_forge.schemas.mentor import MentorRequest, MentorResponse, MentorRunResponse
from career_forge.schemas.tutor import TutorRequest, TutorResponse, TutorRunResponse
from career_forge.services.conversations import recall, record_exchange
from career_forge.services.learner_locale import account_output_locale
from career_forge.services.mentor import load_mentor_context
from career_forge.services.open_assessments import require_assistance
from career_forge.services.provider_switch import stamp_run_provider
from career_forge.services.roadmap import LearnerRoadmap, learner_node, learner_roadmap
from career_forge.services.shared_evidence import pick_evidence
from career_forge.services.tutor import load_tutor_context


def _private_run(
    db: Session, graph_name: str, user_id: str, payload: dict[str, Any],
) -> GraphRun:
    """A private run: its record never holds a word of the conversation.

    The conversation and the evidence have their own rows, which the learner can
    delete. A second copy would survive that.
    """
    return with_trace_input(
        stamp_run_provider(
            GraphRun(
                graph_name=graph_name,
                user_id=user_id,
                input={"user_id": user_id, "help": payload.get("help")},
                private=True,
                private_input={**payload, "output_locale": account_output_locale(user_id, db)},
            ),
            db,
        ),
    )


async def _execute(run: GraphRun) -> GraphRun:
    result = await get_graph_executor().execute(run, stream=False)
    assert isinstance(result, GraphRunResult)
    return result.run


def _keep(
    db: Session, on: LearnerRoadmap, assistant: Assistant, node_id: str | None,
    *, question: str, reply: str, memory: Memory,
) -> str:
    # An attempt may have opened while the model was writing.
    require_assistance(db, on)
    return record_exchange(
        db, on, assistant, node_id, question=question, reply=reply, memory=memory,
    )


async def ask_tutor(db: Session, body: TutorRequest) -> TutorRunResponse:
    on, memory, run = await off_loop_then_release(db, _tutor_turn, db, body)
    run = await _execute(run)
    tutor = unwrap_graph_output(run.output, TutorResponse)
    conversation_id = await off_loop(
        _keep, db, on, "tutor", body.node_id,
        question=body.message, reply=tutor.reply, memory=memory,
    )
    return TutorRunResponse(
        run_id=run.id, status=run.status, tutor=tutor, conversation_id=conversation_id,
    )


def _tutor_turn(db: Session, body: TutorRequest) -> tuple[LearnerRoadmap, Memory, GraphRun]:
    target = learner_node(db, body.user_id, body.node_id, body.roadmap_id)
    require_assistance(db, target.on)
    memory = recall(db, target.on, "tutor", body.node_id)
    run = _private_run(
        db,
        "tutor",
        body.user_id,
        {
            **body.model_dump(mode="json"),
            "history": [item.model_dump() for item in memory.messages],
            "evidence": [
                {"kind": row.kind, "title": row.title, "body": row.body}
                for row in pick_evidence(
                    db, body, *target.on.owns(StudyEvidence),
                    StudyEvidence.skill_node_id == body.node_id,
                    reviewed_at=body.reviewed_at,
                )
            ],
            "context_snapshot": load_tutor_context(db, body.user_id, target).model_dump(),
        },
    )
    return target.on, memory, run


async def ask_mentor(db: Session, body: MentorRequest) -> MentorRunResponse:
    on, memory, run = await off_loop_then_release(db, _mentor_turn, db, body)
    run = await _execute(run)
    mentor = unwrap_graph_output(run.output, MentorResponse)
    conversation_id = await off_loop(
        _keep, db, on, "mentor", None,
        question=body.message, reply=mentor.reply, memory=memory,
    )
    return MentorRunResponse(
        run_id=run.id, status=run.status, mentor=mentor, conversation_id=conversation_id,
    )


def _mentor_turn(db: Session, body: MentorRequest) -> tuple[LearnerRoadmap, Memory, GraphRun]:
    on = learner_roadmap(db, body.user_id, body.roadmap_id)
    require_assistance(db, on)
    memory = recall(db, on, "mentor")
    run = _private_run(
        db,
        "mentor",
        body.user_id,
        {
            **body.model_dump(mode="json"),
            "history": [item.model_dump() for item in memory.messages],
            "context_snapshot": load_mentor_context(db, on).model_dump(mode="json"),
        },
    )
    return on, memory, run
