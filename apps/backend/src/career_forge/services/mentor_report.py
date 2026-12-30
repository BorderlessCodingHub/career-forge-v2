"""Mentor report aggregation — HAC-15."""

from __future__ import annotations

import re
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.demo.ana_state import DEMO_ANA_EXTERNAL_ID, load_demo_diagnosis
from career_forge.db.models.profile import Profile
from career_forge.db.models.knowledge_gap import KnowledgeGap
from career_forge.db.models.user import User
from career_forge.db.models.user_skill_node import UserSkillNode as UserSkillNodeRow
from career_forge.db.repositories.user import get_by_external_id
from career_forge.schemas.common import SkillStatus, ValidationStatus
from career_forge.schemas.diagnosis import DiagnosisResponse
from career_forge.schemas.profile_diagnosis import diagnosis_response_from_profile
from career_forge.schemas.mentor_report import (
    MentorReportGapEntry,
    MentorReportResponse,
    MentorReportSkill,
    MentorReportStudyEntry,
    MentorReportValidationEntry,
)
from career_forge.schemas.roadmap import RoadmapNode
from career_forge.services.attempts import Attempt, list_attempts
from career_forge.services.roadmap import (
    find_artifact,
    get_user_roadmap,
    resolve_skill_node_catalog_entry,
)
from career_forge.services.roadmap.evidence import planned_items

_NODE_ID_PREFIX = re.compile(r"^node-\d+-", re.IGNORECASE)
_SLUG_PATTERN = re.compile(r"^[a-z0-9-]+$")

GOAL_DISPLAY_LABELS: dict[str, str] = {
    "rag-engineer": "Production RAG & Advanced Retrieval",
    "agent-engineer": "Agent Engineering",
    "llm-evals": "LLM Evaluation & Observability",
    "fine-tuning": "Fine-Tuning & Alignment",
    "backend": "Backend Developer",
}


def _ensure_demo_user(session: Session, external_id: str) -> User:
    from scripts.seed import seed_demo_ana

    user = get_by_external_id(session, external_id)
    if user is not None:
        return user
    if external_id == DEMO_ANA_EXTERNAL_ID:
        seed_demo_ana(session)
        user = get_by_external_id(session, external_id)
        if user is not None:
            return user
    msg = f"User not found: {external_id}"
    raise ValueError(msg)


def _humanize_node_id(node_id: str) -> str:
    """Display-only fallback when catalog/DB title lookup fails."""
    slug = _NODE_ID_PREFIX.sub("", node_id)
    readable = slug.replace("-", " ").replace("_", " ").strip()
    return readable.title() if readable else node_id


def _resolve_goal_display(raw: str) -> str:
    """Map stored goal_id slug to human label for mentor-facing report."""
    trimmed = raw.strip()
    if not trimmed:
        return trimmed
    mapped = GOAL_DISPLAY_LABELS.get(trimmed)
    if mapped:
        return mapped
    if not _SLUG_PATTERN.match(trimmed):
        return trimmed
    return _humanize_node_id(trimmed)


def _resolve_node_title(session: Session, node_id: str) -> str:
    try:
        return str(resolve_skill_node_catalog_entry(session, node_id)["title"])
    except ValueError:
        return _humanize_node_id(node_id)


def _entries(
    session: Session, attempts: list[Attempt], titles: dict[str, str],
) -> list[MentorReportValidationEntry]:
    entries: list[MentorReportValidationEntry] = []
    for attempt in attempts:
        intervention = attempt.next_action
        if not intervention and attempt.gaps:
            intervention = f"Review with the learner: {attempt.gaps[0]}"
        entries.append(
            MentorReportValidationEntry(
                attempt_id=attempt.id,
                node_id=attempt.node_id,
                node_title=titles.get(attempt.node_id)
                or _resolve_node_title(session, attempt.node_id),
                modality=attempt.modality,
                score=attempt.score,
                status=ValidationStatus.APROVADO if attempt.passed else ValidationStatus.REVISAR,
                criteria=attempt.criteria,
                strengths=attempt.strengths,
                gaps=attempt.gaps,
                mentor_summary=attempt.summary,
                recommended_intervention=intervention,
                validated_at=attempt.created_at,
            ),
        )
    return entries


def _previous_study(session: Session, user: User) -> list[MentorReportStudyEntry]:
    """Ticks from before Roadmaps were kept apart, on Nodes more than one had."""
    rows = session.scalars(
        select(UserSkillNodeRow).where(
            UserSkillNodeRow.user_id == user.id,
            UserSkillNodeRow.artifact_id.is_(None),
        ),
    )
    entries: list[MentorReportStudyEntry] = []
    for row in rows:
        progress = row.checklist_progress or {}
        done = sum(
            1 for bucket in progress.values() for ticked in bucket.values() if ticked
        )
        if done:
            entries.append(
                MentorReportStudyEntry(
                    node_id=row.skill_node_id,
                    node_title=_resolve_node_title(session, row.skill_node_id),
                    completed_items=done,
                ),
            )
    return entries


def _previous_gaps(session: Session, user: User) -> list[MentorReportGapEntry]:
    rows = session.scalars(
        select(KnowledgeGap)
        .where(
            KnowledgeGap.user_id == user.id,
            KnowledgeGap.artifact_id.is_(None),
            KnowledgeGap.status == "open",
        )
        .order_by(KnowledgeGap.created_at),
    )
    return [
        MentorReportGapEntry(
            node_id=row.skill_node_id,
            node_title=_resolve_node_title(session, row.skill_node_id),
            concept=row.concept,
        )
        for row in rows
    ]


def _planned_activities(node: RoadmapNode) -> list[dict[str, Any]]:
    """Without the practice a mock interview suggested: it leaves the report alone."""
    return planned_items([*node.tasks, *node.references])


def _diagnosis(stored: dict[str, Any] | None) -> DiagnosisResponse | None:
    """Hers, or nothing. The demo learner's never stands in for it."""
    if not stored:
        return None
    return diagnosis_response_from_profile(stored) or DiagnosisResponse.model_validate(stored)


def get_mentor_report(
    session: Session, user_id: str, roadmap_id: uuid.UUID | None = None,
) -> MentorReportResponse:
    """One Roadmap's evidence: study progress and official attempts, side by side."""
    user = _ensure_demo_user(session, user_id)
    artifact = find_artifact(session, user, roadmap_id)

    profile = session.scalar(select(Profile).where(Profile.user_id == user.id))
    stored = profile.diagnosis if profile else None
    if not stored and user_id == DEMO_ANA_EXTERNAL_ID:
        stored = load_demo_diagnosis()
    diagnosis = _diagnosis(stored)

    roadmap = get_user_roadmap(session, user_id, artifact=artifact)
    raw_goal = (
        (artifact.goal_id if artifact else None)
        or (profile.goal if profile and profile.goal else None)
        or (diagnosis.profile.label if diagnosis else "")
    )
    titles = {node.node_id: node.title for node in roadmap.nodes}
    return MentorReportResponse(
        user_id=user.external_id,
        display_name=user.display_name or user.external_id.replace("-", " ").title(),
        goal=_resolve_goal_display(raw_goal),
        track_title=roadmap.track.title,
        profile_label=diagnosis.profile.label if diagnosis else "",
        roadmap_id=roadmap.roadmap_id,
        skills=[
            MentorReportSkill(
                node_id=node.node_id,
                node_title=node.title,
                validated=node.status == SkillStatus.APROVADO,
                mastery_score=node.mastery_score,
                review_recommended=node.review_recommended,
                activities_completed=sum(1 for item in planned if item.get("done")),
                activities_total=len(planned),
            )
            for node in roadmap.nodes
            for planned in [_planned_activities(node)]
        ],
        validations=_entries(session, list_attempts(session, user, artifact), titles),
        previous_history=(
            _entries(session, list_attempts(session, user, None), {}) if artifact else []
        ),
        previous_study=_previous_study(session, user) if artifact else [],
        previous_gaps=_previous_gaps(session, user) if artifact else [],
        learner_gaps=list(diagnosis.gaps) if diagnosis else [],
    )
