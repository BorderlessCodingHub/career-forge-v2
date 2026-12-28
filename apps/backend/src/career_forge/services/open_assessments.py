"""Official attempts in progress. They pause Tutor and Mentor for the learner.

An attempt opens when its questions are handed out. It ends when she hands it
in, when she leaves it, or after ``_LIFETIME`` if she closed the browser. Once
it has ended, its answers are refused: she may have had help since.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.study import OpenAssessment
from career_forge.errors import ConflictError
from career_forge.schemas.assistant import PausedBy
from career_forge.schemas.validation import Modality
from career_forge.services.roadmap import LearnerNode, LearnerRoadmap, get_user_roadmap

_LIFETIME = timedelta(hours=4)


def _alive() -> Any:
    return OpenAssessment.opened_at > datetime.now(UTC) - _LIFETIME


def _this(target: LearnerNode, modality: Modality) -> tuple[Any, ...]:
    return (
        *target.on.owns(OpenAssessment),
        OpenAssessment.skill_node_id == target.node.node_id,
        OpenAssessment.modality == modality,
    )


def open_assessment(session: Session, target: LearnerNode, modality: Modality) -> uuid.UUID:
    """The attempt in progress, or a new one. Two tabs share the same attempt."""
    session.execute(delete(OpenAssessment).where(*_this(target, modality), ~_alive()))
    now = datetime.now(UTC)
    attempt_id = session.scalar(
        insert(OpenAssessment)
        .values(
            id=uuid.uuid4(),
            user_id=target.on.user.id,
            artifact_id=target.on.id,
            skill_node_id=target.node.node_id,
            modality=modality,
            opened_at=now,
        )
        .on_conflict_do_update(constraint="uq_open_assessment", set_={"opened_at": now})
        .returning(OpenAssessment.id),
    )
    session.commit()
    return attempt_id


def leave_assessment(session: Session, target: LearnerNode, modality: Modality) -> None:
    session.execute(delete(OpenAssessment).where(*_this(target, modality)))
    session.commit()


def _closed() -> ConflictError:
    return ConflictError("This attempt has ended. Start a new one to hand in your answers.")


def require_open(
    session: Session, target: LearnerNode, modality: Modality, attempt_id: uuid.UUID | None,
) -> None:
    found = session.scalar(
        select(OpenAssessment.id).where(
            *_this(target, modality), OpenAssessment.id == attempt_id, _alive(),
        ),
    )
    if found is None:
        raise _closed()


def hand_in(
    session: Session, target: LearnerNode, modality: Modality, attempt_id: uuid.UUID | None,
) -> None:
    """End the attempt in the caller's transaction, so it is recorded only once."""
    ended = session.scalar(
        delete(OpenAssessment)
        .where(*_this(target, modality), OpenAssessment.id == attempt_id)
        .returning(OpenAssessment.id),
    )
    if ended is None:
        session.rollback()
        raise _closed()


def paused_by(session: Session, on: LearnerRoadmap) -> PausedBy | None:
    """The newest open attempt of this learner, on any of her Roadmaps."""
    row = session.scalar(
        select(OpenAssessment)
        .where(
            OpenAssessment.user_id == on.user.id,
            # One from before her first Roadmap can no longer be handed in.
            or_(OpenAssessment.artifact_id == on.id, OpenAssessment.artifact_id.is_not(None)),
            _alive(),
        )
        .order_by(OpenAssessment.opened_at.desc())
        .limit(1),
    )
    if row is None:
        return None
    roadmap = on.roadmap
    if row.artifact_id != on.id:
        artifact = session.get(ForgeArtifact, row.artifact_id) if row.artifact_id else None
        roadmap = get_user_roadmap(session, on.user.external_id, artifact=artifact)
    node = roadmap.find(row.skill_node_id)
    return PausedBy(
        roadmap_id=roadmap.roadmap_id,
        node_id=row.skill_node_id,
        node_title=node.title if node else row.skill_node_id,
        modality=row.modality,
        opened_at=row.opened_at,
    )


def require_assistance(
    session: Session, on: LearnerRoadmap, *, who: str = "Tutor and Mentor",
) -> None:
    if paused_by(session, on) is not None:
        raise ConflictError(f"{who} are paused while an official assessment is open")
