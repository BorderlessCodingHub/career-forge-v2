"""Roadmap commands — read, sync and checklist toggle orchestration (HAC-84 split)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.profile import Profile
from career_forge.db.models.skill_node import SkillNode
from career_forge.db.models.user import User
from career_forge.db.models.user_skill_node import UserSkillNode as UserSkillNodeRow
from career_forge.db.repositories.user import ensure_user, get_by_external_id
from career_forge.demo.ana_state import DEMO_ANA_EXTERNAL_ID
from career_forge.errors import ChecklistItemNotFoundError, NodeNotFoundError
from career_forge.schemas.common import SkillStatus, UserSkillNode
from career_forge.schemas.roadmap import RoadmapNode, RoadmapResponse, RoadmapTrack
from career_forge.services.roadmap.assembler import (
    _catalog_node_from_generated_row,
    _evidence_from_node,
    _generated_row_sort_order,
    _merge_node,
    assemble_trail_source,
    build_roadmap_from_catalog,
    row_checklist_counts,
)
from career_forge.services.roadmap.catalog import load_roadmap_catalog
from career_forge.services.roadmap.evidence import planned_items, read_evidence
from career_forge.services.roadmap.progression import open_eligible, recommend
from career_forge.services.roadmap.repository import (
    _delete_stale_generated_rows,
    _ensure_skill_node,
    ensure_catalog_row,
    user_state_map,
    find_artifact,
    scope_id,
)


_INJECTED_NOTE = "Injected must-have (CAR-17)"


def _load_profile(session: Session, user) -> Profile | None:
    if user is None:
        return None
    return session.scalar(select(Profile).where(Profile.user_id == user.id))


def _snapshot_nodes(artifact: ForgeArtifact | None) -> list[UserSkillNode]:
    if artifact is None:
        return []
    return [
        UserSkillNode.model_validate({**raw, "tasks": planned_items(raw.get("tasks") or [])})
        for raw in (artifact.snapshot or [])
        if isinstance(raw, dict) and raw.get("node_id")
    ]


def _new_row(
    user: User, artifact: ForgeArtifact | None, node: UserSkillNode, sort_order: int,
) -> UserSkillNodeRow:
    return UserSkillNodeRow(
        user_id=user.id,
        skill_node_id=node.node_id,
        artifact_id=scope_id(artifact),
        status=node.status.value,
        mastery_score=node.mastery_score,
        review_recommended=False,
        priority=node.priority.value if node.priority else None,
        rationale=node.rationale,
        evidence=_evidence_from_node(node, sort_order=sort_order),
        checklist_progress={},
    )


@dataclass(frozen=True)
class LearnerRoadmap:
    """One learner on one of her Roadmaps. ``artifact`` is None without a forge."""

    user: User
    artifact: ForgeArtifact | None
    roadmap: RoadmapResponse

    @property
    def id(self) -> int | None:
        return scope_id(self.artifact)

    def owns(self, model: Any) -> tuple[Any, Any]:
        """Conditions that keep a query on this learner and this Roadmap."""
        return model.user_id == self.user.id, model.artifact_id == self.id


def learner_roadmap(
    session: Session, user_id: str, roadmap_id: uuid.UUID | None = None,
) -> LearnerRoadmap:
    """The Roadmap with this id, or the active one. Another learner's is a 404."""
    user = ensure_user(session, user_id)
    artifact = find_artifact(session, user, roadmap_id)
    return LearnerRoadmap(user, artifact, get_user_roadmap(session, user_id, artifact=artifact))


@dataclass(frozen=True)
class LearnerNode:
    """One Node on one of the learner's Roadmaps."""

    on: LearnerRoadmap
    node: RoadmapNode

    @property
    def artifact(self) -> ForgeArtifact | None:
        return self.on.artifact

    @property
    def roadmap(self) -> RoadmapResponse:
        return self.on.roadmap


def learner_node(
    session: Session, user_id: str, node_id: str, roadmap_id: uuid.UUID | None = None,
) -> LearnerNode:
    on = learner_roadmap(session, user_id, roadmap_id)
    node = on.roadmap.find(node_id)
    if node is None:
        raise NodeNotFoundError(f"Unknown skill node: {node_id}")
    return LearnerNode(on=on, node=node)


def ensure_state_rows(
    session: Session, user: User, artifact: ForgeArtifact | None,
) -> dict[str, UserSkillNodeRow]:
    """State rows of a Roadmap, creating from its snapshot the ones not stored yet."""
    rows = user_state_map(session, user, artifact)
    planned = _snapshot_nodes(artifact)
    if any(node.node_id not in rows for node in planned):
        # Two first ticks may arrive together. Only one of them creates the rows.
        get_by_external_id(session, user.external_id, lock=True)
        rows = user_state_map(session, user, artifact)
    for index, node in enumerate(planned):
        if node.node_id in rows:
            continue
        if session.get(SkillNode, node.node_id) is None:
            _ensure_skill_node(session, node, sort_order=index)
        rows[node.node_id] = _new_row(user, artifact, node, index)
        session.add(rows[node.node_id])
    session.flush()
    return rows


def key_concepts_by_node(
    session: Session, user: User | None, artifact: ForgeArtifact | None,
) -> dict[str, list[str]]:
    """What the plan of this Roadmap named for each generated Node."""
    if artifact is not None:
        return {node.node_id: node.key_concepts for node in _snapshot_nodes(artifact)}
    if user is None:
        return {}
    return {
        node_id: list(read_evidence(row.evidence).metadata.get("key_concepts") or [])
        for node_id, row in user_state_map(session, user, None).items()
    }


@dataclass(frozen=True)
class TrailProgress:
    """How far one Roadmap went. Mastery and study are counted apart."""

    skills: int
    validated: int
    study_pct: int | None


def trails_progress(
    session: Session, user: User, artifacts: list[ForgeArtifact],
) -> dict[int, TrailProgress]:
    """Progress of several Roadmaps with one query for all of them."""
    rows: dict[tuple[int, str], UserSkillNodeRow] = {
        (row.artifact_id, row.skill_node_id): row
        for row in session.scalars(
            select(UserSkillNodeRow).where(
                UserSkillNodeRow.user_id == user.id,
                UserSkillNodeRow.artifact_id.in_([artifact.id for artifact in artifacts]),
            ),
        )
    }
    progress: dict[int, TrailProgress] = {}
    for artifact in artifacts:
        # A Node without a stored row is still in the state of the snapshot.
        own = [
            rows.get((artifact.id, node.node_id)) or _new_row(user, artifact, node, index)
            for index, node in enumerate(_snapshot_nodes(artifact))
        ]
        counts = [row_checklist_counts(row) for row in own]
        total = sum(count[1] for count in counts)
        progress[artifact.id] = TrailProgress(
            skills=len(own),
            validated=sum(row.status == SkillStatus.APROVADO.value for row in own),
            study_pct=round(100 * sum(count[0] for count in counts) / total) if total else None,
        )
    return progress


def _finished(
    track: RoadmapTrack,
    categories: list,
    nodes: list,
    artifact: ForgeArtifact | None,
) -> RoadmapResponse:
    for node in nodes:
        # Forges before LABS01-251 stored this internal note as the reason.
        if node.rationale == _INJECTED_NOTE:
            node.rationale = None
        if node.description == _INJECTED_NOTE:
            node.description = ""
    opened = open_eligible(sorted(nodes, key=lambda node: node.sort_order))
    return RoadmapResponse(
        roadmap_id=artifact.public_id if artifact else None,
        track=track,
        categories=categories,
        nodes=opened,
        recommendation=recommend(opened),
    )


def get_user_roadmap(
    session: Session,
    user_id: str = "demo-ana",
    *,
    artifact: ForgeArtifact | None = None,
) -> RoadmapResponse:
    """One Roadmap with the learner's state on it. The active one by default.

    When a forge artifact exists, its snapshot is the trail. State from another
    Roadmap never shows here, even for a Node both share.
    """
    user = get_by_external_id(session, user_id)
    if user is not None and artifact is None:
        artifact = find_artifact(session, user)
    profile = _load_profile(session, user)
    track_id = profile.track_id if profile is not None else None
    if artifact is not None and artifact.goal_id:
        track_id = artifact.goal_id
    state_by_node = user_state_map(session, user, artifact) if user is not None else {}
    planned = _snapshot_nodes(artifact)
    if user is not None:
        for index, node in enumerate(planned):
            if node.node_id not in state_by_node:
                # Transient, never added to the session.
                state_by_node[node.node_id] = _new_row(user, artifact, node, index)
    if not state_by_node:
        # Ana's sample progress is only ever Ana's.
        sample = None if user_id == DEMO_ANA_EXTERNAL_ID else {}
        empty = build_roadmap_from_catalog(sample, track_id=track_id)
        return _finished(empty.track, empty.categories, empty.nodes, None)

    catalog = load_roadmap_catalog(track_id)
    catalog_nodes = sorted(catalog["nodes"], key=lambda n: n.get("sort_order", 0))
    catalog_ids = {node["id"] for node in catalog_nodes}
    generated_nodes = [
        _catalog_node_from_generated_row(row)
        for row in sorted(
            (row for node_id, row in state_by_node.items() if node_id not in catalog_ids),
            key=_generated_row_sort_order,
        )
    ]
    source_nodes, categories = assemble_trail_source(
        catalog=catalog,
        catalog_nodes=catalog_nodes,
        state_by_node=state_by_node,
        generated_nodes=generated_nodes,
        snapshot=(artifact.snapshot if planned else None),
    )
    nodes = [
        _merge_node(node, state_by_node.get(node["id"]), None) for node in source_nodes
    ]
    return _finished(
        RoadmapTrack.model_validate(catalog["track"]), categories, nodes, artifact,
    )


def _has_stored_checklist(row: UserSkillNodeRow) -> bool:
    """True when the stored envelope already holds study-plan tasks or references."""
    return any(
        item.get("type") in ("task", "reference")
        for item in read_evidence(row.evidence).checklist
    )


def sync_user_graph(
    session: Session,
    user_id: str,
    nodes: list[UserSkillNode],
    *,
    commit: bool = True,
    artifact: ForgeArtifact | None = None,
) -> RoadmapResponse:
    """Upsert a graph into one Roadmap's state and return the merged Roadmap.

    The plan (tasks and references) follows the graph. On a forged Roadmap the
    learner's status and mastery do not: only an official attempt moves them.
    Approval is never withdrawn here.
    """
    user = ensure_user(session, user_id)
    if artifact is None:
        artifact = find_artifact(session, user)

    existing = user_state_map(session, user, artifact)
    incoming_ids = {node.node_id for node in nodes}
    if artifact is None and any(node.node_id not in existing for node in nodes):
        _delete_stale_generated_rows(session, existing, incoming_ids)
        existing = user_state_map(session, user, artifact)
    for index, node in enumerate(nodes, start=len(existing)):
        _ensure_skill_node(session, node, sort_order=index)
        row = existing.get(node.node_id)
        if row is None:
            session.add(_new_row(user, artifact, node, index))
            continue
        if node.tasks or node.references or not _has_stored_checklist(row):
            stored = read_evidence(row.evidence)
            planned = read_evidence(_evidence_from_node(node, sort_order=index))
            planned.validation = stored.validation
            planned.remediation = stored.remediation
            row.evidence = planned.to_storage()
        if artifact is None and row.status != SkillStatus.APROVADO.value:
            row.status = node.status.value
            row.mastery_score = node.mastery_score
            row.priority = node.priority.value if node.priority else None
            row.rationale = node.rationale

    if commit:
        session.commit()
    else:
        session.flush()
    return get_user_roadmap(session, user_id, artifact=artifact)


def toggle_checklist_item(
    session: Session,
    user_id: str,
    node_id: str,
    item_type: Literal["task", "reference"],
    item_id: str,
    done: bool,
    roadmap_id: uuid.UUID | None = None,
) -> RoadmapResponse:
    """Persist lightweight checklist progress for a single task or reference item."""
    user = ensure_user(session, user_id)
    artifact = find_artifact(session, user, roadmap_id)

    roadmap = get_user_roadmap(session, user_id, artifact=artifact)
    node = roadmap.find(node_id)
    if node is None:
        raise NodeNotFoundError(f"Node {node_id} not found")

    items = node.tasks if item_type == "task" else node.references
    if not any(str(item.get("id")) == item_id for item in items):
        raise ChecklistItemNotFoundError(
            f"Unknown {item_type} item_id {item_id} for node {node_id}",
        )

    row = ensure_state_rows(session, user, artifact).get(node_id)
    if row is None:
        get_by_external_id(session, user_id, lock=True)
        row = user_state_map(session, user, artifact).get(node_id)
    if row is None:
        row = ensure_catalog_row(session, user, node_id, roadmap, artifact)
    # Another tick may be saving this same Node.
    session.refresh(row, with_for_update=True)

    progress = dict(row.checklist_progress or {})
    bucket_key = "tasks" if item_type == "task" else "references"
    bucket = dict(progress.get(bucket_key) or {})
    bucket[item_id] = done
    progress[bucket_key] = bucket
    row.checklist_progress = progress
    session.commit()
    if done:
        from career_forge.services.continuity import record_roadmap_presence

        record_roadmap_presence(session, user_id)
    return get_user_roadmap(session, user_id, artifact=artifact)
