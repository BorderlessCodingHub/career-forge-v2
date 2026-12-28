"""Roadmap service facade — re-exports the split modules (HAC-84).

Historically a single 503-LOC module; split into catalog / assembler /
repository / commands. This facade preserves the public import surface
(`from career_forge.services.roadmap import X`) used across services, API
routes and tests, including the private helpers exercised by test_roadmap.
"""

from __future__ import annotations

from career_forge.services.roadmap.assembler import (
    _catalog_node_from_generated_row,
    _checklist_counts,
    _enrich_checklist_items,
    _evidence_from_node,
    _generated_row_sort_order,
    _merge_node,
    _stable_item_id,
    assemble_trail_source,
    build_roadmap_from_catalog,
)
from career_forge.services.roadmap.evidence import EvidenceEnvelope, read_evidence
from career_forge.services.roadmap.catalog import (
    DEFAULT_DEMO_STATE,
    ROADMAP_PATH,
    load_roadmap_catalog,
    resolve_skill_node_catalog_entry,
)
from career_forge.services.roadmap.commands import (
    LearnerNode,
    LearnerRoadmap,
    ensure_state_rows,
    get_user_roadmap,
    key_concepts_by_node,
    learner_node,
    learner_roadmap,
    sync_user_graph,
    toggle_checklist_item,
    trails_progress,
)
from career_forge.services.roadmap.repository import (
    _delete_stale_generated_rows,
    _ensure_skill_node,
    ensure_catalog_row,
    user_state_map,
    find_artifact,
    scope_id,
)

__all__ = [
    "DEFAULT_DEMO_STATE",
    "LearnerNode",
    "LearnerRoadmap",
    "ROADMAP_PATH",
    "assemble_trail_source",
    "build_roadmap_from_catalog",
    "ensure_state_rows",
    "find_artifact",
    "get_user_roadmap",
    "key_concepts_by_node",
    "learner_node",
    "learner_roadmap",
    "load_roadmap_catalog",
    "resolve_skill_node_catalog_entry",
    "scope_id",
    "sync_user_graph",
    "toggle_checklist_item",
    "trails_progress",
]
