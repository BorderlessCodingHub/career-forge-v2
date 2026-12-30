"""Assessment run orchestration — official attempts + free mock interview (HAC-79).

Owns the GraphRun → executor → unwrap → response pipeline that the thin API
routes delegate to. Only an official attempt is recorded.
"""

from __future__ import annotations

import uuid

from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from career_forge.ai.executor import get_graph_executor
from career_forge.ai.run import (
    GraphRun,
    GraphRunResult,
    get_graph_run_store,
    unwrap_graph_output,
)
from career_forge.db.session import off_loop, off_loop_then_release
from career_forge.schemas.mock_interview import MockInterviewRequest, MockInterviewRunResponse
from career_forge.schemas.roadmap import RoadmapNode, RoadmapResponse
from career_forge.schemas.validation import (
    AssessmentInput,
    Modality,
    ValidationQuestionsResponse,
    ValidationRequest,
    ValidationResponse,
    ValidationRunResponse,
)
from career_forge.services import knowledge_gaps as knowledge_gaps_service
from career_forge.services import mock_interview as mock_interview_service
from career_forge.services import planning as planning_service
from career_forge.services import validation as validation_service
from career_forge.services.assessment_persistence import record_official_attempt
from career_forge.services.learner_locale import account_output_locale
from career_forge.services.open_assessments import hand_in, open_assessment, require_open
from career_forge.services.roadmap import LearnerNode, get_user_roadmap, learner_node
from career_forge.services.provider_switch import stamp_run_provider
from career_forge.services.mock_interview_session import (
    MockInterviewSessionRecord,
    consume_mock_interview_session,
)


def _new_run(
    db: Session, graph_name: str, body: ValidationRequest | MockInterviewRequest,
) -> GraphRun:
    run = stamp_run_provider(
        GraphRun(graph_name=graph_name, user_id=body.user_id, input=body.model_dump(mode="json")),
        db,
    )
    get_graph_run_store().save(run)
    return run


async def _execute(run: GraphRun) -> tuple[str, str, list[dict], ValidationResponse]:
    """Run an assessment graph; return run metadata + validation."""
    result = await get_graph_executor().execute(run, stream=False)
    assert isinstance(result, GraphRunResult)

    validation = unwrap_graph_output(result.run.output, ValidationResponse)
    return result.run.id, result.run.status, result.events, validation


def _schedule_gap_capture(
    background_tasks: BackgroundTasks,
    mcq_session: MockInterviewSessionRecord,
    body: MockInterviewRequest,
) -> None:
    """Capture gabarito → concept mapping and classify gaps off the critical path."""
    wrong_items, correct_concepts = knowledge_gaps_service.build_gap_capture(mcq_session, body)
    background_tasks.add_task(
        knowledge_gaps_service.classify_and_store_gaps,
        user_id=body.user_id,
        node_id=body.node_id,
        node_title=body.node_title,
        wrong_items=[item.model_dump() for item in wrong_items],
        correct_concepts=correct_concepts,
        roadmap_id=mcq_session.roadmap_id,
    )


def start_validation(
    db: Session,
    user_id: str,
    node_id: str,
    modality: Modality,
    roadmap_id: uuid.UUID | None,
) -> ValidationQuestionsResponse:
    """Hand out the questions, which opens the attempt."""
    target = learner_node(db, user_id, node_id, roadmap_id)
    questions = validation_service.build_validation_questions(
        node_id,
        db,
        locale=account_output_locale(user_id, db),
        modality=modality,
        target=target,
    )
    return ValidationQuestionsResponse(
        **questions.model_dump(), attempt_id=open_assessment(db, target, modality),
    )


async def run_validation(db: Session, body: ValidationRequest) -> ValidationRunResponse:
    """Official attempt: ask → grade → record → reread the Roadmap.

    A failure to grade or to record is an error. The learner never sees a grade
    that was not saved.
    """
    attempt, run = await off_loop_then_release(db, _official_run, db, body)
    run_id, status, events, validation = await _execute(run)
    node, roadmap = await off_loop(_record, db, body, attempt, validation)
    return ValidationRunResponse(
        run_id=run_id,
        status=status,
        events=events,
        validation=validation,
        node_id=body.node_id,
        node_status=node.status.value,
        mastery_score=node.mastery_score,
        review_recommended=node.review_recommended,
        roadmap_id=roadmap.roadmap_id,
        plan_update=planning_service.build_plan_update(
            body.node_id, attempt.node_title, validation,
        ),
        roadmap=roadmap,
    )


def _official_run(db: Session, body: ValidationRequest) -> tuple[AssessmentInput, GraphRun]:
    target = learner_node(db, body.user_id, body.node_id, body.roadmap_id)
    require_open(db, target, body.modality, body.attempt_id)
    attempt = validation_service.prepare_attempt(db, body, target)
    return attempt, _new_run(db, "validation", attempt)


def _record(
    db: Session, body: ValidationRequest, attempt: AssessmentInput, validation: ValidationResponse,
) -> tuple[RoadmapNode, RoadmapResponse]:
    # Grading takes seconds. Judge the lock by the Roadmap as it is now.
    target = learner_node(db, body.user_id, body.node_id, attempt.roadmap_id)
    # She may have left it from another tab meanwhile. Then nothing is recorded.
    hand_in(db, target, body.modality, body.attempt_id)
    record_official_attempt(db, target, attempt, validation)

    roadmap = get_user_roadmap(db, body.user_id, artifact=target.artifact)
    return next(item for item in roadmap.nodes if item.node_id == body.node_id), roadmap


async def run_mock_interview(
    db: Session,
    body: MockInterviewRequest,
    background_tasks: BackgroundTasks,
) -> MockInterviewRunResponse:
    """Free practice: feedback and practice gaps. No grade, history or progression."""
    run_id: str | None = None
    events: list[dict] = []
    status = "completed"

    if body.session_id:
        validation, target, mcq_session = await off_loop_then_release(db, _hand_in_mock, db, body)
        _schedule_gap_capture(background_tasks, mcq_session, body)
    else:
        target, run = await off_loop_then_release(db, _mock_run, db, body)
        run_id, status, events, validation = await _execute(run)

    return MockInterviewRunResponse(
        run_id=run_id,
        status=status,
        events=events,
        validation=validation,
        node_id=body.node_id,
        node_status=target.node.status.value,
        mastery_score=target.node.mastery_score,
        roadmap=target.roadmap,
    )


def _hand_in_mock(
    db: Session, body: MockInterviewRequest,
) -> tuple[ValidationResponse, LearnerNode, MockInterviewSessionRecord]:
    validation, mcq_session = mock_interview_service.evaluate_mcq_session(body)
    # Before the session ends: a missing Node must not cost her the answers.
    target = learner_node(db, body.user_id, body.node_id, mcq_session.roadmap_id)
    consume_mock_interview_session(mcq_session.session_id)
    return validation, target, mcq_session


def _mock_run(db: Session, body: MockInterviewRequest) -> tuple[LearnerNode, GraphRun]:
    target = learner_node(db, body.user_id, body.node_id, body.roadmap_id)
    if not body.rubric:
        questions = mock_interview_service.build_mock_interview_questions(
            body.node_id, db, study_block=target.node.model_dump(),
        )
        body = body.model_copy(
            update={"rubric": [question.rubric_criterion for question in questions.questions]},
        )
    return target, _new_run(db, "mock_interview", body)
