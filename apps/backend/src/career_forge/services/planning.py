"""What changed on the Roadmap after an official attempt (HAC-11, LABS01-251)."""

from __future__ import annotations

from career_forge.schemas.common import Priority, ValidationStatus
from career_forge.schemas.forge import GraphPatch, NodePatch
from career_forge.schemas.planning import PlanUpdateResponse, TodayFocus
from career_forge.schemas.roadmap import RoadmapResponse
from career_forge.schemas.validation import ValidationResponse


def describe_changes(
    before: RoadmapResponse, after: RoadmapResponse, node_id: str,
) -> GraphPatch:
    """The assessed Node plus every Node the attempt opened."""
    previous = {node.node_id: node.status for node in before.nodes}
    recommended = after.recommendation.node_id if after.recommendation else None
    changed = [
        node
        for node in after.nodes
        if node.node_id == node_id or node.status != previous.get(node.node_id)
    ]
    opened = [node.title for node in changed if node.node_id != node_id]
    return GraphPatch(
        patches=[
            NodePatch(
                node_id=node.node_id,
                status=node.status,
                mastery_estimated=node.mastery_score,
                priority=Priority.HIGH if node.node_id == recommended else Priority.MEDIUM,
                rationale=node.rationale or "",
            )
            for node in changed
        ],
        summary=f"Opened: {', '.join(opened)}" if opened else "No other Node changed",
    )


def build_plan_update(
    node_id: str,
    node_title: str,
    validation: ValidationResponse,
) -> PlanUpdateResponse:
    """Mission banner payload after an attempt."""
    failed = validation.status == ValidationStatus.REVISAR
    objective = validation.next_action
    if failed and validation.gaps:
        objective = f"{validation.gaps[0]} — {validation.next_action}"
    return PlanUpdateResponse(
        today_focus=TodayFocus(
            node_id=node_id,
            title=node_title,
            duration_minutes=45 if failed else 30,
            objective=objective,
        ),
        next_mission=f"{node_title} — {objective[:72].rstrip()}…"
        if len(objective) > 72
        else f"{node_title} — {objective}",
    )
