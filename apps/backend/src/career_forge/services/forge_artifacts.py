"""Forge artifact catalog — list + open with freeze-before-promote (CAR-25)."""

from __future__ import annotations

import uuid
from dataclasses import asdict

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.skill_node import SkillNode
from career_forge.db.models.user import User
from career_forge.db.models.validation import Validation
from career_forge.db.repositories.user import ensure_user, get_by_external_id
from career_forge.errors import BadRequestError, NotFoundError
from career_forge.schemas.common import UserSkillNode
from career_forge.schemas.forge_artifacts import ForgeArtifactSummary
from career_forge.schemas.roadmap import (
    RoadmapCategory,
    RoadmapNode,
    RoadmapResponse,
    RoadmapTrack,
)
from career_forge.services.roadmap import ensure_state_rows, get_user_roadmap, trails_progress
from career_forge.services.roadmap.catalog import load_roadmap_catalog


class ForgeArtifactNotFoundError(NotFoundError):
    """Artifact missing or not owned by the caller."""


def _persistable_checklist_items(items: list[dict]) -> list[dict[str, str]]:
    return [
        {
            str(key): str(value)
            for key, value in item.items()
            if key != "done" and value is not None
        }
        for item in items
    ]


def live_user_skill_nodes(
    session: Session, external_id: str, artifact: ForgeArtifact,
) -> list[UserSkillNode]:
    """Rebuild snapshot-shaped nodes from the live roadmap (includes post-forge progress)."""
    roadmap = get_user_roadmap(session, external_id, artifact=artifact)
    node_ids = [node.node_id for node in roadmap.nodes]
    concepts_by_id: dict[str, list[str]] = {}
    if node_ids:
        rows = session.scalars(select(SkillNode).where(SkillNode.id.in_(node_ids))).all()
        concepts_by_id = {row.id: list(row.key_concepts or []) for row in rows}
    return [
        UserSkillNode(
            node_id=node.node_id,
            title=node.title,
            status=node.status,
            mastery_score=node.mastery_score,
            priority=node.priority,
            rationale=node.rationale,
            prerequisites=list(node.prerequisites or []),
            key_concepts=concepts_by_id.get(node.node_id, []),
            tasks=_persistable_checklist_items(node.tasks),
            references=_persistable_checklist_items(node.references),
        )
        for node in roadmap.nodes
    ]


def list_forges(session: Session, external_id: str) -> list[ForgeArtifact]:
    user = get_by_external_id(session, external_id)
    if user is None:
        return []
    return list(
        session.scalars(
            select(ForgeArtifact)
            .where(ForgeArtifact.user_id == user.id)
            .order_by(ForgeArtifact.created_at.desc(), ForgeArtifact.id.desc()),
        ),
    )


def open_forge(
    session: Session,
    external_id: str,
    public_id: uuid.UUID,
) -> RoadmapResponse:
    """Switch Roadmaps. Each keeps its own state, so the target resumes as it was left.

    The snapshot of the one being closed is still refreshed: a release from
    before Roadmaps kept their own state reads progress from there.
    """
    user = ensure_user(session, external_id)
    target = session.scalar(
        select(ForgeArtifact).where(
            ForgeArtifact.public_id == public_id,
            ForgeArtifact.user_id == user.id,
        ),
    )
    if target is None:
        raise ForgeArtifactNotFoundError("Forge artifact not found")

    if target.is_active:
        return get_user_roadmap(session, external_id)

    active = session.scalar(
        select(ForgeArtifact).where(
            ForgeArtifact.user_id == user.id,
            ForgeArtifact.is_active.is_(True),
        ),
    )
    if active is not None and active.id != target.id:
        live_nodes = live_user_skill_nodes(session, external_id, active)
        if live_nodes:
            active.snapshot = [n.model_dump(mode="json") for n in live_nodes]

    session.execute(
        update(ForgeArtifact)
        .where(ForgeArtifact.user_id == user.id, ForgeArtifact.is_active.is_(True))
        .values(is_active=False),
    )

    target.is_active = True
    ensure_state_rows(session, user, target)
    session.commit()
    return get_user_roadmap(session, external_id, artifact=target)


def _last_milestones(
    session: Session, user: User, artifacts: list[ForgeArtifact],
) -> dict[int, dict[str, object]]:
    """The last skill she validated on each Roadmap."""
    rows = session.execute(
        select(Validation.artifact_id, Validation.skill_node_id, Validation.created_at)
        .where(
            Validation.user_id == user.id,
            Validation.passed.is_(True),
            Validation.artifact_id.in_([artifact.id for artifact in artifacts]),
        )
        .distinct(Validation.artifact_id)
        .order_by(Validation.artifact_id, Validation.created_at.desc()),
    )
    titles = {
        (artifact.id, node.get("node_id")): node.get("title")
        for artifact in artifacts
        for node in artifact.snapshot or []
        if isinstance(node, dict)
    }
    return {
        artifact_id: {
            "node_id": node_id,
            "title": titles.get((artifact_id, node_id)) or node_id,
            "validated_at": validated_at,
        }
        for artifact_id, node_id, validated_at in rows
    }


def artifact_summaries(
    session: Session, artifacts: list[ForgeArtifact],
) -> list[ForgeArtifactSummary]:
    """List items of one learner (no snapshot, no serial id)."""
    if not artifacts:
        return []
    user = session.get_one(User, artifacts[0].user_id)
    progress = trails_progress(session, user, artifacts)
    milestones = _last_milestones(session, user, artifacts)
    return [
        ForgeArtifactSummary(
            public_id=row.public_id,
            goal_id=row.goal_id,
            title=row.title,
            is_active=row.is_active,
            created_at=row.created_at,
            graph_run_id=row.graph_run_id,
            last_milestone=milestones.get(row.id),
            **asdict(progress[row.id]),
        )
        for row in artifacts
    ]


def update_forge_title(
    session: Session,
    external_id: str,
    public_id: uuid.UUID,
    title: str,
) -> ForgeArtifact:
    """Rename an owned forge artifact. Raises ForgeArtifactNotFoundError if missing."""
    user = get_by_external_id(session, external_id)
    if user is None:
        raise ForgeArtifactNotFoundError("Forge artifact not found")
    target = session.scalar(
        select(ForgeArtifact).where(
            ForgeArtifact.public_id == public_id,
            ForgeArtifact.user_id == user.id,
        ),
    )
    if target is None:
        raise ForgeArtifactNotFoundError("Forge artifact not found")
    cleaned = title.strip()
    if not cleaned:
        raise BadRequestError("Title must not be empty")
    target.title = cleaned[:200]
    session.commit()
    session.refresh(target)
    return target


def roadmap_from_snapshot(artifact: ForgeArtifact) -> RoadmapResponse:
    """Build a read-only RoadmapResponse from an artifact snapshot (no promote)."""
    catalog = load_roadmap_catalog(artifact.goal_id)
    track = RoadmapTrack.model_validate(catalog["track"])
    user_nodes = [UserSkillNode.model_validate(raw) for raw in artifact.snapshot]
    nodes: list[RoadmapNode] = []
    for index, node in enumerate(user_nodes):
        tasks = [
            {
                **{k: v for k, v in item.items() if v is not None},
                "id": item.get("id") or f"task-{i}",
                "done": bool(item.get("done", False)),
            }
            for i, item in enumerate(node.tasks)
        ]
        references = [
            {
                **{k: v for k, v in item.items() if v is not None},
                "id": item.get("id") or f"ref-{i}",
                "done": bool(item.get("done", False)),
            }
            for i, item in enumerate(node.references)
        ]
        completed = sum(1 for item in [*tasks, *references] if item.get("done"))
        nodes.append(
            RoadmapNode(
                node_id=node.node_id,
                title=node.title or node.node_id,
                category="ai_generated",
                description=node.rationale or "",
                icon="sparkles",
                side="left" if index % 2 == 0 else "right",
                sort_order=index,
                prerequisites=list(node.prerequisites or []),
                outcomes=[
                    str(t.get("outcome", ""))
                    for t in node.tasks
                    if t.get("outcome")
                ],
                rubric=[
                    str(t.get("evidence_prompt", ""))
                    for t in node.tasks
                    if t.get("evidence_prompt")
                ],
                status=node.status,
                mastery_score=node.mastery_score,
                priority=node.priority,
                rationale=node.rationale,
                tasks=tasks,
                references=references,
                checklist_completed=completed,
                checklist_total=len(tasks) + len(references),
            ),
        )
    return RoadmapResponse(
        track=track,
        categories=[RoadmapCategory(id="ai_generated", label="Plano gerado por IA")],
        nodes=nodes,
    )
