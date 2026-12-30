"""Build learner + study-block context for MCQ mock interview generation (HAC-65)."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.orm import Session

from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import DomainError
from career_forge.services.forge_context import LearnerForgeContext, build_forge_context_from_input
from career_forge.services.profile_diagnosis import load_forge_motor_input
from career_forge.services.roadmap import (
    find_artifact,
    get_user_roadmap,
    key_concepts_by_node,
    resolve_skill_node_catalog_entry,
)


def _strip_checklist_fields(items: list[dict]) -> list[dict[str, str]]:
    return [
        {str(key): str(value) for key, value in item.items() if key != "done" and value is not None}
        for item in items
    ]


def _open_gap_concepts(
    session: Session, *, user_id: str, node_id: str, roadmap_id: uuid.UUID | None,
) -> list[str]:
    """Unresolved gap concepts for this node — lets the next mock target weak spots (HAC-68)."""
    try:
        from career_forge.services.knowledge_gaps import list_open_gaps

        gaps = list_open_gaps(
            session, user_id=user_id, skill_node_id=node_id, roadmap_id=roadmap_id,
        )
        return [gap.concept for gap in gaps]
    except Exception:
        return []


def build_mock_interview_context(
    session: Session,
    *,
    user_id: str,
    node_id: str,
    roadmap_id: uuid.UUID | None = None,
) -> tuple[dict[str, Any], LearnerForgeContext | None]:
    """Return study-block payload + optional learner forge context."""
    node = resolve_skill_node_catalog_entry(session, node_id)

    user = get_by_external_id(session, user_id)
    artifact = find_artifact(session, user, roadmap_id) if user is not None else None
    roadmap = get_user_roadmap(session, user_id, artifact=artifact)
    roadmap_node = roadmap.find(node_id)
    tasks = _strip_checklist_fields(roadmap_node.tasks if roadmap_node else [])
    references = _strip_checklist_fields(roadmap_node.references if roadmap_node else [])

    open_gaps = _open_gap_concepts(
        session, user_id=user_id, node_id=node_id, roadmap_id=roadmap_id,
    )

    concepts = key_concepts_by_node(session, user, artifact).get(node_id)
    if concepts:
        node = {**node, "key_concepts": concepts}
    if roadmap_node is not None:
        # Her own Roadmap wins over the catalog row other learners may share.
        mine = roadmap_node.model_dump(
            include={"title", "description", "prerequisites", "outcomes", "rubric"},
        )
        node = {**node, **{key: value for key, value in mine.items() if value}}

    study_block = {
        "node_id": node_id,
        "title": node.get("title") or node_id,
        "description": node.get("description") or (roadmap_node.description if roadmap_node else ""),
        "rationale": roadmap_node.rationale if roadmap_node else None,
        "prerequisites": node.get("prerequisites") or [],
        "tasks": tasks,
        "references": references,
        "outcomes": node.get("outcomes") or [],
        "rubric": node.get("rubric") or [],
        "key_concepts": node.get("key_concepts") or [],
        "open_gaps": open_gaps,
    }

    learner: LearnerForgeContext | None = None
    try:
        motor_input = load_forge_motor_input(session, user_id)
        learner = build_forge_context_from_input(user_id=user_id, input_data=motor_input)
    except DomainError:
        learner = None

    return study_block, learner


def format_context_for_prompt(
    study_block: dict[str, Any],
    learner: LearnerForgeContext | None,
) -> str:
    lines = [
        "## Study chapter",
        f"Title (may include logistics — extract the technical topic): {study_block['title']}",
        f"Description: {study_block.get('description') or '—'}",
    ]
    if study_block.get("rationale"):
        lines.append(f"Rationale: {study_block['rationale']}")
    if study_block.get("key_concepts"):
        lines.extend(
            [
                "Canonical chapter key concepts (USE as the direct base for questions):",
                "; ".join(study_block["key_concepts"]),
            ],
        )
    if study_block.get("tasks"):
        lines.append("Practice tasks (signal of technical content):")
        for task in study_block["tasks"]:
            title = task.get("title", "Task")
            outcome = task.get("outcome", "")
            evidence = task.get("evidence_prompt", "")
            lines.append(f"- {title} | outcome: {outcome} | evidence: {evidence}")
    if study_block.get("references"):
        lines.append("Official references (use to anchor questions):")
        for ref in study_block["references"]:
            snippet = ref.get("snippet") or ref.get("description") or ""
            suffix = f" — {snippet}" if snippet else ""
            lines.append(f"- {ref.get('title', 'Ref')} ({ref.get('url', '')}){suffix}")
    if study_block.get("outcomes"):
        lines.append("Expected outcomes: " + "; ".join(study_block["outcomes"]))
    if study_block.get("open_gaps"):
        lines.extend(
            [
                "",
                "## Learner open gaps in this chapter",
                "Include 1-2 questions (gap_probe phase) covering these not-yet-mastered concepts:",
                "; ".join(study_block["open_gaps"]),
            ],
        )
    if learner is not None:
        lines.extend(["", "## Learner profile", learner.compact_summary()])
    return "\n".join(lines)
