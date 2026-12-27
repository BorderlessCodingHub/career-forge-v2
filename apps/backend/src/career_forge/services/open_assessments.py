"""Official attempts in progress. They pause Tutor and Mentor on their Roadmap.

An attempt opens when its questions are handed out. It ends when she hands it
in, when she leaves it, or after ``_LIFETIME`` if she closed the browser.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from career_forge.db.models.study import OpenAssessment
from career_forge.errors import ConflictError
from career_forge.schemas.assistant import PausedBy
from career_forge.schemas.validation import Modality
from career_forge.services.roadmap import LearnerRoadmap
from career_forge.services.validation import AssessmentTarget

_LIFETIME = timedelta(hours=4)


def open_assessment(session: Session, target: AssessmentTarget, modality: Modality) -> None:
    now = datetime.now(UTC)
    session.execute(
        insert(OpenAssessment)
        .values(
            user_id=target.on.user.id,
            artifact_id=target.on.id,
            skill_node_id=target.node.node_id,
            modality=modality,
            opened_at=now,
        )
        .on_conflict_do_update(constraint="uq_open_assessment", set_={"opened_at": now}),
    )
    session.commit()


def close_assessment(session: Session, target: AssessmentTarget, modality: Modality) -> None:
    session.execute(
        delete(OpenAssessment).where(
            *target.on.owns(OpenAssessment),
            OpenAssessment.skill_node_id == target.node.node_id,
            OpenAssessment.modality == modality,
        ),
    )
    session.commit()


def paused_by(session: Session, on: LearnerRoadmap) -> PausedBy | None:
    row = session.scalar(
        select(OpenAssessment)
        .where(
            *on.owns(OpenAssessment),
            OpenAssessment.opened_at > datetime.now(UTC) - _LIFETIME,
        )
        .order_by(OpenAssessment.opened_at.desc())
        .limit(1),
    )
    if row is None:
        return None
    node = on.roadmap.find(row.skill_node_id)
    return PausedBy(
        node_id=row.skill_node_id,
        node_title=node.title if node else row.skill_node_id,
        modality=row.modality,
        opened_at=row.opened_at,
    )


def require_assistance(session: Session, on: LearnerRoadmap) -> None:
    if paused_by(session, on) is not None:
        raise ConflictError("Tutor and Mentor are paused while an official assessment is open")
