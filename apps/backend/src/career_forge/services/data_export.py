"""Her own copy: profile, Roadmaps, assessments, evidence and conversations (LABS01-251).

Each field is named here. Nothing is copied wholesale from a table, so a new
column with a secret does not leak into the file.
"""

from __future__ import annotations

import io
import json
import zipfile
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.diagnosis_session import DiagnosisSessionRecord
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.knowledge_gap import KnowledgeGap
from career_forge.db.models.profile import Profile
from career_forge.db.models.study import StudyEvidence
from career_forge.db.models.user import User
from career_forge.db.models.user_skill_node import UserSkillNode
from career_forge.db.models.validation import Validation
from career_forge.schemas.profile_diagnosis import parse_profile_diagnosis
from career_forge.services.conversations import list_conversations, messages_by_conversation
from career_forge.services.export_text import readable_copy
from career_forge.services.me_profile import public_email
from career_forge.services.open_assessments import require_assistance
from career_forge.services.roadmap import get_user_roadmap, learner_roadmap
from career_forge.services.sensitive_data import hide_sensitive

_NODE_FIELDS = {
    "node_id", "title", "category", "description", "prerequisites", "outcomes", "status",
    "mastery_score", "review_recommended", "rationale", "tasks", "references",
}


def _profile(session: Session, user: User) -> dict[str, Any]:
    row = session.scalar(select(Profile).where(Profile.user_id == user.id))
    record = parse_profile_diagnosis(row.diagnosis) if row else None
    interviews = session.scalars(
        select(DiagnosisSessionRecord)
        .where(DiagnosisSessionRecord.user_id == user.external_id)
        .order_by(DiagnosisSessionRecord.created_at),
    )
    gaps = session.scalars(
        select(KnowledgeGap)
        .where(KnowledgeGap.user_id == user.id)
        .order_by(KnowledgeGap.created_at),
    )
    return {
        "name": user.display_name,
        "email": public_email(user.email),
        "phone": user.phone,
        "language": user.ui_locale,
        "created_at": user.created_at,
        "study_reminders": user.study_reminders_consent_at is not None,
        "reminder_schedule": {
            "days": user.reminder_days,
            "time": f"{user.reminder_time:%H:%M}",
            "timezone": user.reminder_timezone,
        } if user.reminder_days and user.reminder_time else None,
        "deletion_requested_at": user.deletion_requested_at,
        "diagnosis": record.model_dump(mode="json") if record else None,
        "diagnosis_interviews": [
            {
                "started_at": item.created_at,
                "goal_id": item.intake.get("goal_id"),
                "motivation": item.intake.get("motivation"),
                "years_xp": item.intake.get("years_xp"),
                "weekly_hours": item.intake.get("weekly_hours"),
                "mode": item.intake.get("mode"),
                "cv_signals": item.cv_signals,
                "turns": item.transcript,
            }
            for item in interviews
        ],
        "practice_gaps": [
            {
                "node_id": gap.skill_node_id,
                "concept": gap.concept,
                "severity": gap.severity,
                "evidence": gap.evidence,
                "suggested_remediation": gap.suggested_remediation,
                "status": gap.status,
                "created_at": gap.created_at,
            }
            for gap in gaps
        ],
    }


def _roadmaps(
    session: Session, user: User, artifacts: list[ForgeArtifact],
) -> list[dict[str, Any]]:
    found = [
        {
            "id": artifact.public_id,
            "title": artifact.title,
            "goal_id": artifact.goal_id,
            "active": artifact.is_active,
            "created_at": artifact.created_at,
            "nodes": [
                node.model_dump(mode="json", include=_NODE_FIELDS)
                for node in get_user_roadmap(session, user.external_id, artifact=artifact).nodes
            ],
        }
        for artifact in artifacts
    ]
    # Progress nothing ties to one Roadmap stays apart, as the report shows it.
    earlier = session.scalars(
        select(UserSkillNode).where(
            UserSkillNode.user_id == user.id, UserSkillNode.artifact_id.is_(None),
        ),
    ).all()
    if earlier:
        found.append(
            {
                "id": None,
                "title": None,
                "nodes": [
                    {
                        "node_id": row.skill_node_id,
                        "title": row.skill_node_id,
                        "status": row.status,
                        "mastery_score": row.mastery_score,
                        "checklist": row.checklist_progress,
                    }
                    for row in earlier
                ],
            },
        )
    return found


def _collect(session: Session, user: User) -> dict[str, Any]:
    artifacts = list(
        session.scalars(
            select(ForgeArtifact)
            .where(ForgeArtifact.user_id == user.id)
            .order_by(ForgeArtifact.created_at),
        ),
    )
    roadmap_of = {artifact.id: artifact.public_id for artifact in artifacts}
    attempts = session.scalars(
        select(Validation).where(Validation.user_id == user.id).order_by(Validation.created_at),
    )
    evidence = session.scalars(
        select(StudyEvidence)
        .where(StudyEvidence.user_id == user.id)
        .order_by(StudyEvidence.created_at),
    )
    said = messages_by_conversation(session, user)
    return {
        "exported_at": datetime.now(UTC),
        "profile": _profile(session, user),
        "roadmaps": _roadmaps(session, user, artifacts),
        "assessments": [
            {
                "roadmap_id": roadmap_of.get(row.artifact_id),
                "node_id": row.skill_node_id,
                "modality": row.modality,
                "score": row.score,
                "passed": row.passed,
                "feedback": row.feedback,
                "outcome": row.outcome,
                "questions": row.questions,
                "answers": row.answers,
                "created_at": row.created_at,
            }
            for row in attempts
        ],
        "evidence": [
            {
                "roadmap_id": roadmap_of.get(row.artifact_id),
                "node_id": row.skill_node_id,
                "kind": row.kind,
                "title": row.title,
                "body": row.body,
                "created_at": row.created_at,
                "updated_at": row.updated_at,
            }
            for row in evidence
        ],
        "conversations": [
            {
                **item.model_dump(mode="json", exclude={"id", "messages"}),
                "messages": [
                    {"role": row.role, "content": row.content, "created_at": row.created_at}
                    for row in said[item.id]
                ],
            }
            for item in list_conversations(session, user)
        ],
    }


def _redact(value: Any) -> Any:
    """Apply the same secret filter to both formats, including nested free text."""
    if isinstance(value, str):
        return hide_sensitive(value, credentials_only=True)
    if isinstance(value, dict):
        return {key: _redact(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_redact(item) for item in value]
    return value


def export_archive(session: Session, external_id: str) -> bytes:
    """A ZIP with one JSON file and one to read.

    Refused during an official attempt, when her conversations are hidden.
    """
    on = learner_roadmap(session, external_id)
    require_assistance(session, on)
    # One round trip through JSON, so both files say exactly the same.
    encoded = json.dumps(
        _redact(_collect(session, on.user)), ensure_ascii=False, indent=2, default=_plain,
    )
    session.rollback()
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("career-forge.json", encoded)
        archive.writestr(
            "career-forge.md", readable_copy(json.loads(encoded), on.user.ui_locale),
        )
    return buffer.getvalue()


def _plain(value: Any) -> str:
    return value.isoformat() if isinstance(value, datetime) else str(value)
