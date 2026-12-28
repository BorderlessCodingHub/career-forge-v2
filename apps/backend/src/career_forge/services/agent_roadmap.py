"""List saved Roadmaps, read the active one, and tick one checklist item (ADR-011).

The list does not open a Roadmap. Without an active forge the list is empty
and the read and the checklist fail. The static catalog is not this surface.
A locked Node is refused here. The product checklist is a different command.
"""

from __future__ import annotations

from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.user_skill_node import UserSkillNode
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NodeNotFoundError,
    NotFoundError,
)
from career_forge.schemas.agent_roadmap import AgentRoadmapSummary
from career_forge.schemas.common import SkillStatus
from career_forge.schemas.roadmap import RoadmapResponse
from career_forge.services.forge_artifacts import list_forges
from career_forge.services.open_assessments import paused_by
from career_forge.services.roadmap import (
    get_user_roadmap,
    learner_roadmap,
    toggle_checklist_item,
)


def _active_artifact(session: Session, external_id: str) -> ForgeArtifact | None:
    user = get_by_external_id(session, external_id)
    if user is None:
        return None
    return session.scalar(
        select(ForgeArtifact).where(
            ForgeArtifact.user_id == user.id,
            ForgeArtifact.is_active.is_(True),
        ),
    )


def _snapshot_node_ids(artifact: ForgeArtifact) -> set[str]:
    return {
        str(raw["node_id"])
        for raw in (artifact.snapshot or [])
        if isinstance(raw, dict) and raw.get("node_id")
    }


def list_saved_roadmaps(session: Session, external_id: str) -> list[AgentRoadmapSummary]:
    if _active_artifact(session, external_id) is None:
        return []
    return [
        AgentRoadmapSummary(
            title=row.title,
            goal=row.goal_id,
            active=row.is_active,
            forged_at=row.created_at,
        )
        for row in list_forges(session, external_id)
    ]


def read_active_roadmap(session: Session, external_id: str) -> RoadmapResponse:
    """The active trail the product shows. Never the static catalog."""
    active = _active_artifact(session, external_id)
    snapshot_ids = _snapshot_node_ids(active) if active is not None else set()
    has_rows = False
    if active is not None:
        has_rows = (
            session.scalar(
                select(UserSkillNode.id)
                .where(UserSkillNode.user_id == active.user_id)
                .limit(1),
            )
            is not None
        )
    if active is None or not snapshot_ids or not has_rows:
        raise NotFoundError("No active Roadmap")
    roadmap = get_user_roadmap(session, external_id)
    returned = {node.node_id for node in roadmap.nodes}
    if snapshot_ids.isdisjoint(returned):
        raise NotFoundError("No active Roadmap")
    return roadmap


def for_agent(session: Session, external_id: str, roadmap: RoadmapResponse) -> dict[str, Any]:
    """What the Coding agent reads. During an official attempt, nothing that answers it.

    Titles, state, progress and the ids to mark stay (ADR-014).
    """
    payload = roadmap.model_dump(mode="json")
    paused = paused_by(session, learner_roadmap(session, external_id))
    if paused is None:
        return payload
    for node in payload["nodes"]:
        node |= {"description": "", "rationale": None, "outcomes": [], "rubric": []}
        for kind in ("tasks", "references"):
            node[kind] = [
                {key: item[key] for key in ("id", "title", "done") if key in item}
                for item in node[kind]
            ]
    payload["recommendation"] = None
    return payload | {"paused_by": paused.model_dump(mode="json")}


def update_checklist_item(
    session: Session,
    external_id: str,
    node_id: str,
    item_type: Literal["task", "reference"],
    item_id: str,
    done: bool,
    *,
    roadmap_id: str,
) -> RoadmapResponse:
    """Mark or unmark one item on the active Roadmap. A locked Node stays as it is."""
    roadmap = read_active_roadmap(session, external_id)
    if not roadmap_id:
        raise BadRequestError("Send the roadmap_id that read_roadmap returned.")
    if roadmap_id != str(roadmap.roadmap_id):
        raise ConflictError("The learner opened another Roadmap. Read it again before marking.")
    node = roadmap.find(node_id)
    if node is None:
        raise NodeNotFoundError(f"Node {node_id} not found")
    if node.status == SkillStatus.BLOQUEADO:
        raise ForbiddenError("A locked Node is refused", code="locked_node")
    return toggle_checklist_item(
        session, external_id, node_id, item_type, item_id, done, roadmap_id=roadmap.roadmap_id,
    )
