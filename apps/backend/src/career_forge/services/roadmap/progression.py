"""What a learner may open next, from real approvals only (LABS01-251).

Pure rules over an ordered Roadmap. Nothing here is stored: a locked Node
opens as soon as its prerequisites are approved, for every eligible Node.
"""

from __future__ import annotations

from career_forge.schemas.common import SkillStatus, UserSkillNode
from career_forge.schemas.roadmap import RoadmapNode, RoadmapRecommendation


def without_approvals(nodes: list[UserSkillNode]) -> list[UserSkillNode]:
    """A graph from outside may suggest validating a Node, never approve it."""
    return [
        node.model_copy(update={"status": SkillStatus.VALIDAR})
        if node.status == SkillStatus.APROVADO
        else node
        for node in nodes
    ]


def _requirements(nodes: list[RoadmapNode], index: int) -> list[str]:
    """Prerequisites that exist on this Roadmap, else the Node just before.

    The planner may name a prerequisite that is not a Node here. That can never
    be approved, so the order of the Roadmap decides instead.
    """
    node = nodes[index]
    here = {item.node_id for item in nodes} - {node.node_id}
    declared = [item for item in node.prerequisites if item in here]
    if declared or index == 0:
        return declared
    return [nodes[index - 1].node_id]


def _approved(nodes: list[RoadmapNode]) -> set[str]:
    return {node.node_id for node in nodes if node.status == SkillStatus.APROVADO}


def open_eligible(nodes: list[RoadmapNode]) -> list[RoadmapNode]:
    """Open every locked Node whose prerequisites are approved."""
    approved = _approved(nodes)
    opened: list[RoadmapNode] = []
    for index, node in enumerate(nodes):
        if node.status == SkillStatus.BLOQUEADO:
            required = _requirements(nodes, index)
            if approved.issuperset(required):
                status = SkillStatus.VALIDAR if required else SkillStatus.RECOMENDADO
                node = node.model_copy(update={"status": status})
        opened.append(node)
    return opened


def recommend(nodes: list[RoadmapNode]) -> RoadmapRecommendation | None:
    """The Next Node and why. Every other open Node stays available."""
    titles = {node.node_id: node.title for node in nodes}
    approved = _approved(nodes)
    for index, node in enumerate(nodes):
        if node.status in (SkillStatus.APROVADO, SkillStatus.BLOQUEADO):
            continue
        met = [item for item in _requirements(nodes, index) if item in approved]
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
    return None
