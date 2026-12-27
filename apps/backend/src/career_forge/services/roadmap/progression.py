"""What a learner may open next, from real approvals only (LABS01-251).

Pure rules over an ordered Roadmap. Nothing here is stored: a locked Node
opens as soon as its prerequisites are approved, for every eligible Node.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol, TypeVar

from career_forge.schemas.common import SkillStatus, UserSkillNode
from career_forge.schemas.roadmap import RoadmapNode, RoadmapRecommendation


class _Spine(Protocol):
    status: str


SpineT = TypeVar("SpineT", bound=_Spine)


def next_node(nodes: Sequence[SpineT]) -> SpineT | None:
    """The Next Node: first on the spine that is neither approved nor locked."""
    for node in nodes:
        if node.status not in (SkillStatus.APROVADO, SkillStatus.BLOQUEADO):
            return node
    return None


def without_mastery(nodes: list[UserSkillNode]) -> list[UserSkillNode]:
    """A graph from the browser may suggest validating a Node, never approve or grade it."""
    return [
        node.model_copy(
            update={
                "mastery_score": 0,
                "status": SkillStatus.VALIDAR
                if node.status == SkillStatus.APROVADO
                else node.status,
            },
        )
        for node in nodes
    ]


def _requirements(nodes: list[RoadmapNode], index: int) -> list[str]:
    """Prerequisites that exist on this Roadmap.

    The planner may name a prerequisite that is not a Node here. That can never
    be approved. When none is left, the Node just before decides instead.
    """
    node = nodes[index]
    here = {item.node_id for item in nodes} - {node.node_id}
    declared = [item for item in node.prerequisites if item in here]
    if declared or index == 0 or not node.prerequisites:
        return declared
    return [nodes[index - 1].node_id]


def _approved(nodes: list[RoadmapNode]) -> set[str]:
    return {node.node_id for node in nodes if node.status == SkillStatus.APROVADO}


def open_eligible(nodes: list[RoadmapNode]) -> list[RoadmapNode]:
    """Open every locked Node whose prerequisites are approved.

    Each Node then lists the prerequisites that decide, so the learner sees the real reason.
    """
    approved = _approved(nodes)
    opened: list[RoadmapNode] = []
    for index, node in enumerate(nodes):
        required = _requirements(nodes, index)
        status = node.status
        if status == SkillStatus.BLOQUEADO and approved.issuperset(required):
            status = SkillStatus.VALIDAR if required else SkillStatus.RECOMENDADO
        opened.append(node.model_copy(update={"status": status, "prerequisites": required}))
    return opened


def recommend(nodes: list[RoadmapNode]) -> RoadmapRecommendation | None:
    """The Next Node and why. Every other open Node stays available."""
    node = next_node(nodes)
    if node is None:
        return None
    titles = {item.node_id: item.title for item in nodes}
    approved = _approved(nodes)
    met = [item for item in _requirements(nodes, nodes.index(node)) if item in approved]
    if node.status == SkillStatus.REVISAR:
        reason = "review"
    elif met:
        reason = "prerequisites_met"
    else:
        reason = "start"
    return RoadmapRecommendation(
        node_id=node.node_id,
        reason=reason,
        prerequisites=[titles[item] for item in met],
    )
