"""Roadmap DTO assembly — node merge, checklist enrichment, evidence (HAC-84 split)."""

from __future__ import annotations

from typing import Any

from career_forge.db.models.user_skill_node import UserSkillNode as UserSkillNodeRow
from career_forge.schemas.common import Priority, SkillStatus, UserSkillNode
from career_forge.schemas.roadmap import (
    RoadmapCategory,
    RoadmapNode,
    RoadmapResponse,
    RoadmapTrack,
)
from career_forge.services.roadmap.catalog import DEFAULT_DEMO_STATE, load_roadmap_catalog
from career_forge.services.roadmap.evidence import (
    EvidenceEnvelope,
    _format_checklist_item,
    planned_items,
    read_evidence,
)


def _stable_item_id(item_type: str, index: int) -> str:
    prefix = "task" if item_type == "task" else "ref"
    return f"{prefix}-{index}"


def _enrich_checklist_items(
    items: list[dict[str, str]],
    bucket_key: str,
    checklist_progress: dict[str, Any],
) -> list[dict[str, str | bool]]:
    bucket = checklist_progress.get(bucket_key) or {}
    enriched: list[dict[str, str | bool]] = []
    item_type = "task" if bucket_key == "tasks" else "reference"
    for index, item in enumerate(items):
        item_id = item.get("id") or _stable_item_id(item_type, index)
        done = bool(bucket.get(item_id, False))
        enriched.append({**item, "id": item_id, "done": done})
    return enriched


def _checklist_counts(
    tasks: list[dict[str, str | bool]],
    references: list[dict[str, str | bool]],
) -> tuple[int, int]:
    items = [*tasks, *references]
    total = len(items)
    completed = sum(1 for item in items if item.get("done"))
    return completed, total


def _row_checklists(
    envelope: EvidenceEnvelope, checklist_progress: dict[str, Any],
) -> tuple[list[dict[str, str | bool]], list[dict[str, str | bool]]]:
    tasks = _enrich_checklist_items(
        [_format_checklist_item(item) for item in envelope.task_items()],
        "tasks",
        checklist_progress,
    )
    references = _enrich_checklist_items(
        [_format_checklist_item(item) for item in envelope.reference_items()],
        "references",
        checklist_progress,
    )
    return tasks, references


def row_checklist_counts(row: UserSkillNodeRow) -> tuple[int, int]:
    """Items done and items in total on one Node, as the Roadmap shows them."""
    return _checklist_counts(
        *_row_checklists(read_evidence(row.evidence), row.checklist_progress or {}),
    )


def _merge_node(
    catalog_node: dict[str, Any],
    user_row: UserSkillNodeRow | None,
    fallback: dict[str, Any] | None,
) -> RoadmapNode:
    state = fallback or {}
    envelope = EvidenceEnvelope()
    checklist_progress: dict[str, Any] = {}
    if user_row is not None:
        envelope = read_evidence(user_row.evidence)
        checklist_progress = user_row.checklist_progress or {}
        state = {
            "status": user_row.status,
            "review_recommended": user_row.review_recommended,
            "mastery_score": user_row.mastery_score,
            "priority": user_row.priority,
            "rationale": user_row.rationale,
        }

    status = SkillStatus(state.get("status", SkillStatus.BLOQUEADO))
    priority_raw = state.get("priority")
    priority = Priority(priority_raw) if priority_raw else None

    tasks, references = _row_checklists(envelope, checklist_progress)
    completed, total = _checklist_counts(tasks, references)

    return RoadmapNode(
        node_id=catalog_node["id"],
        title=catalog_node["title"],
        category=catalog_node["category"],
        description=catalog_node.get("description") or "",
        icon=catalog_node.get("icon") or "code",
        side=catalog_node.get("side") or "left",
        sort_order=catalog_node.get("sort_order", 0),
        prerequisites=catalog_node.get("prerequisites") or [],
        outcomes=catalog_node.get("outcomes") or [],
        rubric=catalog_node.get("rubric") or [],
        status=status,
        mastery_score=int(state.get("mastery_score", 0)),
        review_recommended=bool(state.get("review_recommended", False)),
        priority=priority,
        rationale=state.get("rationale"),
        tasks=tasks,
        references=references,
        checklist_completed=completed,
        checklist_total=total,
    )


def build_roadmap_from_catalog(
    user_state: dict[str, dict[str, Any]] | None = None,
    track_id: str | None = None,
) -> RoadmapResponse:
    """The static catalog. Ana's demo state unless the caller passes one."""
    catalog = load_roadmap_catalog(track_id)
    state = DEFAULT_DEMO_STATE if user_state is None else user_state
    track = catalog["track"]
    nodes = [
        _merge_node(node, None, state.get(node["id"]))
        for node in sorted(catalog["nodes"], key=lambda n: n.get("sort_order", 0))
    ]
    return RoadmapResponse(
        track=RoadmapTrack.model_validate(track),
        categories=[RoadmapCategory.model_validate(c) for c in catalog["categories"]],
        nodes=nodes,
    )


def _evidence_from_node(node: UserSkillNode, *, sort_order: int) -> dict[str, Any]:
    envelope = EvidenceEnvelope(
        checklist=[
            *({"type": "task", **task} for task in node.tasks),
            *({"type": "reference", **reference} for reference in node.references),
        ],
        metadata={
            "sort_order": sort_order,
            "title": node.title,
            "prerequisites": list(node.prerequisites or []),
            "key_concepts": list(node.key_concepts or []),
        },
    )
    return envelope.to_storage()


def _source_node_from_snapshot(
    raw: dict[str, Any],
    *,
    index: int,
    state_by_node: dict[str, UserSkillNodeRow],
) -> dict[str, Any] | None:
    """Build a spine source dict from one forge snapshot entry (share-view contract)."""
    node_id = raw.get("node_id")
    if not node_id:
        return None
    node_id = str(node_id)
    row = state_by_node.get(node_id)
    skill = getattr(row, "skill_node", None) if row is not None else None
    title = raw.get("title") or (skill.title if skill is not None else None) or node_id
    rationale = raw.get("rationale")
    if rationale is None and row is not None:
        rationale = getattr(row, "rationale", None)
    tasks = planned_items(raw.get("tasks") or [])
    return {
        "id": node_id,
        "title": str(title),
        "category": "ai_generated",
        "description": str(rationale or ""),
        "icon": "sparkles",
        "side": "left" if index % 2 == 0 else "right",
        "sort_order": index,
        # Only hers. The shared row of this id may come from another learner's plan.
        "prerequisites": list(raw.get("prerequisites") or []),
        "outcomes": [str(task["outcome"]) for task in tasks if task.get("outcome")],
        "rubric": [str(task["evidence_prompt"]) for task in tasks if task.get("evidence_prompt")],
    }


def assemble_trail_source(
    *,
    catalog: dict[str, Any],
    catalog_nodes: list[dict[str, Any]],
    state_by_node: dict[str, UserSkillNodeRow],
    generated_nodes: list[dict[str, Any]],
    snapshot: list[dict[str, Any]] | None = None,
) -> tuple[list[dict[str, Any]], list[RoadmapCategory]]:
    """Pick the learner-facing trail.

    An active forge snapshot is the product trail (CAR-24). Walk it in
    stored order as one ``ai_generated`` sequence (share-view contract) so
    the map does not regroup catalog IDs by static category. Leftover
    ``ai-generated`` rows not in the snapshot must not hide or reorder the trail.
    """
    generated_category = [RoadmapCategory(id="ai_generated", label="Plano gerado por IA")]

    if snapshot:
        source: list[dict[str, Any]] = []
        for index, raw in enumerate(snapshot):
            if not isinstance(raw, dict):
                continue
            node = _source_node_from_snapshot(
                raw, index=index, state_by_node=state_by_node
            )
            if node is not None:
                source.append(node)
        if source:
            return source, generated_category

    if generated_nodes:
        return generated_nodes, generated_category
    return catalog_nodes, [
        RoadmapCategory.model_validate(c) for c in catalog.get("categories", [])
    ]


def _catalog_node_from_generated_row(
    row: UserSkillNodeRow,
) -> dict[str, Any]:
    envelope = read_evidence(row.evidence)
    tasks = planned_items(envelope.task_items())
    sort_order = _generated_row_sort_order(row)
    own = envelope.metadata
    # Rows from before ADR-019 have their order only in the shared row.
    shared = row.skill_node.prerequisites if row.skill_node else []
    return {
        "id": row.skill_node_id,
        "title": own.get("title")
        or (row.skill_node.title if row.skill_node else row.skill_node_id),
        "category": "ai_generated",
        "description": row.rationale or "",
        "icon": "sparkles",
        "side": "left" if sort_order % 2 == 0 else "right",
        "sort_order": sort_order,
        "prerequisites": own.get("prerequisites", shared),
        "outcomes": [task.get("outcome", "") for task in tasks if task.get("outcome")],
        "rubric": [
            task.get("evidence_prompt", "")
            for task in tasks
            if task.get("evidence_prompt")
        ],
    }


def _generated_row_sort_order(row: UserSkillNodeRow) -> int:
    sort_order = read_evidence(row.evidence).sort_order()
    if sort_order is not None:
        return sort_order
    if row.skill_node is not None:
        return row.skill_node.sort_order
    return 0
