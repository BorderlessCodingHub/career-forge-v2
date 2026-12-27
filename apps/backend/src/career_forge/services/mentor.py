"""Mentor grounding — the whole Roadmap, and what deserves a review (LABS01-251).

The Mentor never writes to the Roadmap. A suggestion is a reason and a link;
ignoring it only hides it.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from career_forge.ai.tools.mentor_llm import generate_mentor_reply
from career_forge.ai.tracing import LlmTraceContext
from career_forge.db.models.study import DismissedSuggestion
from career_forge.demo.ana_state import (
    DEMO_ANA_EXTERNAL_ID,
    DEMO_ANA_SKILL_STATE,
    DEMO_ANA_VALIDATIONS,
)
from career_forge.errors import NotFoundError
from career_forge.schemas.assistant import ChatMessage
from career_forge.schemas.common import SkillStatus
from career_forge.schemas.mentor import (
    MentorContextSnapshot,
    MentorRequest,
    MentorResponse,
    ReviewSuggestion,
)
from career_forge.services.attempts import Attempt, list_attempts
from career_forge.services.knowledge_gaps import list_open_gaps
from career_forge.services.roadmap import LearnerRoadmap


def _demo_context(roadmap_title: str) -> MentorContextSnapshot:
    """Sample progress of the demo learner. Nobody else gets it."""
    evidence = [state.get("evidence") or {} for state in DEMO_ANA_SKILL_STATE.values()]
    feedback = [str(item["feedback"]) for item in DEMO_ANA_VALIDATIONS if item.get("feedback")]
    return MentorContextSnapshot(
        roadmap_title=roadmap_title,
        recent_gaps=[gap for item in evidence for gap in item.get("gaps") or []][:4],
        recent_strengths=[text for item in evidence for text in item.get("strengths") or []][:4],
        validation_count=len(DEMO_ANA_VALIDATIONS),
        last_validation_feedback=feedback[-1] if feedback else None,
    )


def _suggestions(
    session: Session, on: LearnerRoadmap, attempts: list[Attempt],
) -> list[ReviewSuggestion]:
    """Nodes whose latest official attempt fell short, newest reason first."""
    latest: dict[str, Attempt] = {}
    for attempt in attempts:
        latest.setdefault(attempt.node_id, attempt)
    ignored = set(
        session.scalars(
            select(DismissedSuggestion.key).where(*on.owns(DismissedSuggestion)),
        ),
    )
    found: list[ReviewSuggestion] = []
    for node in on.roadmap.nodes:
        if node.status != SkillStatus.REVISAR and not node.review_recommended:
            continue
        attempt = latest.get(node.node_id)
        key = f"review:{node.node_id}:{attempt.id if attempt else 'earlier'}"
        if key in ignored:
            continue
        found.append(
            ReviewSuggestion(
                key=key,
                node_id=node.node_id,
                node_title=node.title,
                score=attempt.score if attempt else None,
                attempted_at=attempt.created_at if attempt else None,
                gaps=attempt.gaps[:2] if attempt else [],
            ),
        )
    return sorted(
        found,
        key=lambda item: item.attempted_at.timestamp() if item.attempted_at else 0,
        reverse=True,
    )


def load_mentor_context(session: Session, on: LearnerRoadmap) -> MentorContextSnapshot:
    attempts = list_attempts(session, on.user, on.artifact, newest_first=True)
    if on.user.external_id == DEMO_ANA_EXTERNAL_ID and not attempts:
        return _demo_context(on.roadmap.track.title)
    # The concept-level ledger is more precise than an attempt's prose (HAC-68).
    concepts = [
        item.concept
        for item in list_open_gaps(
            session,
            user_id=on.user.external_id,
            roadmap_id=on.artifact.public_id if on.artifact else None,
        )
    ]
    recent = attempts[:5]
    gaps = [*concepts, *(gap for attempt in recent for gap in attempt.gaps)]
    recommendation = on.roadmap.recommendation
    upcoming = on.roadmap.find(recommendation.node_id) if recommendation else None
    return MentorContextSnapshot(
        roadmap_title=on.roadmap.track.title,
        skills=[f"{node.title}: {node.status.value}" for node in on.roadmap.nodes],
        next_title=upcoming.title if upcoming else None,
        recent_gaps=list(dict.fromkeys(gaps))[:4],
        recent_strengths=[item for attempt in recent for item in attempt.strengths][:4],
        validation_count=len(attempts),
        last_validation_feedback=next((item.summary for item in recent if item.summary), None),
        suggestions=_suggestions(session, on, attempts),
    )


def dismiss_suggestion(session: Session, on: LearnerRoadmap, key: str) -> None:
    """Hide one suggestion. The Roadmap stays as it is."""
    attempts = list_attempts(session, on.user, on.artifact, newest_first=True)
    if key not in {item.key for item in _suggestions(session, on, attempts)}:
        raise NotFoundError("Suggestion not found")
    session.execute(
        insert(DismissedSuggestion)
        .values(user_id=on.user.id, artifact_id=on.id, key=key)
        .on_conflict_do_nothing(),
    )
    session.commit()


def build_mentor_response(
    payload: MentorRequest,
    context: MentorContextSnapshot,
    *,
    history: list[ChatMessage] | None = None,
    trace: LlmTraceContext | None = None,
    locale: str | None = None,
) -> MentorResponse:
    reply = generate_mentor_reply(
        message=payload.message,
        history=history or [],
        context=context,
        trace=trace,
        locale=locale,
    )
    return MentorResponse(reply=reply, context_snapshot=context)
