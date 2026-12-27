"""Study desk: one Node, where she stopped on it, and her evidence (LABS01-251).

None of this grades her. Opening a Reference or saving evidence changes neither
the checklist nor mastery, and no assistant is told.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import Select, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from career_forge.db.models import study as rows
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import BadRequestError, NodeNotFoundError, NotFoundError
from career_forge.schemas.roadmap import RoadmapNode
from career_forge.schemas.study import (
    Evidence,
    EvidenceCreate,
    EvidenceDraft,
    EvidenceList,
    StudyDesk,
    StudyPosition,
    StudyPositionUpdate,
)
from career_forge.services.fundamentals import chapters_for_skill
from career_forge.services.open_assessments import paused_by
from career_forge.services.roadmap import (
    LearnerNode,
    LearnerRoadmap,
    learner_node,
    learner_roadmap,
)


def _resume_node(session: Session, on: LearnerRoadmap) -> RoadmapNode:
    """Where she stopped. On a Roadmap she has not studied, the Next Node."""
    stopped = session.scalars(
        select(rows.StudyPosition.skill_node_id)
        .where(*on.owns(rows.StudyPosition))
        .order_by(rows.StudyPosition.updated_at.desc()),
    )
    recommended = on.roadmap.recommendation
    candidates = [*stopped, recommended.node_id if recommended else None]
    found = next((node for item in candidates if (node := on.roadmap.find(item))), None)
    if found is None and on.roadmap.nodes:
        found = on.roadmap.nodes[0]
    if found is None:
        raise NodeNotFoundError("This Roadmap has no Nodes")
    return found


def open_desk(
    session: Session, user_id: str, roadmap_id: uuid.UUID | None, node_id: str | None,
) -> StudyDesk:
    if node_id:
        target = learner_node(session, user_id, node_id, roadmap_id)
        on, node = target.on, target.node
    else:
        on = learner_roadmap(session, user_id, roadmap_id)
        node = _resume_node(session, on)
    row = session.scalar(
        select(rows.StudyPosition).where(
            *on.owns(rows.StudyPosition), rows.StudyPosition.skill_node_id == node.node_id,
        ),
    )
    return StudyDesk(
        roadmap_id=on.roadmap.roadmap_id,
        roadmap_title=on.roadmap.track.title,
        goal_id=on.artifact.goal_id if on.artifact else None,
        active=on.artifact is not None and on.artifact.is_active,
        node=node,
        position=StudyPosition(
            section=row.section, reference_id=row.reference_id, focus=row.focus,
        ) if row else None,
        chapters=chapters_for_skill(node.node_id),
        paused_by=paused_by(session, on),
    )


def save_position(session: Session, body: StudyPositionUpdate) -> StudyPosition:
    target = learner_node(session, body.user_id, body.node_id, body.roadmap_id)
    if body.reference_id is not None and body.reference_id not in {
        str(item.get("id")) for item in target.node.references
    }:
        raise BadRequestError("Unknown Reference on this Node")
    values = {
        "section": body.section,
        "reference_id": body.reference_id,
        "updated_at": datetime.now(UTC),
    }
    if body.focus is not None:
        values["focus"] = body.focus
    focus = session.scalar(
        insert(rows.StudyPosition)
        .values(
            user_id=target.on.user.id,
            artifact_id=target.on.id,
            skill_node_id=body.node_id,
            **values,
        )
        .on_conflict_do_update(constraint="uq_study_position", set_=values)
        .returning(rows.StudyPosition.focus),
    )
    session.commit()
    return StudyPosition(section=body.section, reference_id=body.reference_id, focus=focus)


def _public(row: rows.StudyEvidence) -> Evidence:
    return Evidence(
        id=row.id, kind=row.kind, title=row.title, body=row.body, updated_at=row.updated_at,
    )


def _on_node(target: LearnerNode) -> Select[tuple[rows.StudyEvidence]]:
    return (
        select(rows.StudyEvidence)
        .where(
            *target.on.owns(rows.StudyEvidence),
            rows.StudyEvidence.skill_node_id == target.node.node_id,
        )
        .order_by(rows.StudyEvidence.created_at)
    )


def list_evidence(session: Session, target: LearnerNode) -> EvidenceList:
    """Evidence of this Node, and what she saved before she had any Roadmap.

    Nothing says which Roadmap the older one belongs to, so it is not assigned.
    """
    earlier: list[rows.StudyEvidence] = []
    if target.artifact is not None:
        earlier = list(
            session.scalars(
                select(rows.StudyEvidence)
                .where(
                    rows.StudyEvidence.user_id == target.on.user.id,
                    rows.StudyEvidence.artifact_id.is_(None),
                )
                .order_by(rows.StudyEvidence.created_at),
            ),
        )
    return EvidenceList(
        evidence=[_public(row) for row in session.scalars(_on_node(target))],
        previous=[_public(row) for row in earlier],
    )


def pick_evidence(
    session: Session, target: LearnerNode, ids: list[uuid.UUID],
) -> list[dict[str, str]]:
    """The items she ticked for one message, as the Tutor reads them."""
    if not ids:
        return []
    found = session.scalars(_on_node(target).where(rows.StudyEvidence.id.in_(ids))).all()
    if len(found) != len(set(ids)):
        raise NotFoundError("Evidence not found")
    return [{"kind": row.kind, "title": row.title, "body": row.body} for row in found]


def add_evidence(session: Session, body: EvidenceCreate) -> Evidence:
    target = learner_node(session, body.user_id, body.node_id, body.roadmap_id)
    row = rows.StudyEvidence(
        user_id=target.on.user.id,
        artifact_id=target.on.id,
        skill_node_id=body.node_id,
        kind=body.kind,
        title=body.title,
        body=body.body,
    )
    session.add(row)
    session.commit()
    return _public(row)


def _mine(session: Session, user_id: str, evidence_id: uuid.UUID) -> rows.StudyEvidence:
    user = get_by_external_id(session, user_id)
    row = session.get(rows.StudyEvidence, evidence_id)
    if user is None or row is None or row.user_id != user.id:
        raise NotFoundError("Evidence not found")
    return row


def edit_evidence(
    session: Session, user_id: str, evidence_id: uuid.UUID, body: EvidenceDraft,
) -> Evidence:
    row = _mine(session, user_id, evidence_id)
    row.kind, row.title, row.body = body.kind, body.title, body.body
    session.commit()
    return _public(row)


def delete_evidence(session: Session, user_id: str, evidence_id: uuid.UUID) -> None:
    session.delete(_mine(session, user_id, evidence_id))
    session.commit()
