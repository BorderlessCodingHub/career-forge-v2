"""Roadmap HTTP routes — HAC-9."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.schemas.roadmap import ChecklistToggleRequest, RoadmapResponse, RoadmapSyncRequest
from career_forge.services import roadmap as roadmap_service
from career_forge.services.continuity import record_roadmap_presence
from career_forge.services.roadmap.progression import without_mastery
from career_forge.services.video_references import merge_stored_video_references

router = APIRouter()


@router.get("/", response_model=RoadmapResponse)
@router.get("/current", response_model=RoadmapResponse)
def get_roadmap(
    external_id: EmailExternalId,
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> RoadmapResponse:
    """Return one of the learner's Roadmaps; the active one when none is named.

    ``GET /roadmap/current`` is preferred behind Next.js (App Router page occupies
    ``/roadmap``). ``GET /roadmap/`` remains for direct API / tests.
    """
    return roadmap_service.learner_roadmap(db, external_id, roadmap_id).roadmap


@router.post("/sync", response_model=RoadmapResponse)
def sync_roadmap(
    body: RoadmapSyncRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> RoadmapResponse:
    """Keep a graph the browser holds, for a learner without a forge.

    A forge saves its own Roadmap on the server. Writing over it from here could
    change the criteria of an assessment, or put one Roadmap's Tasks on another.
    """
    current = roadmap_service.get_user_roadmap(db, external_id)
    if current.roadmap_id is not None:
        return current
    nodes = merge_stored_video_references(db, external_id, without_mastery(body.nodes))
    return roadmap_service.sync_user_graph(db, external_id, nodes)


@router.post("/presence")
def post_roadmap_presence(
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    """Opening the Roadmap or a Reference. Not token refresh, Welcome, or the Identity gate."""
    record_roadmap_presence(db, external_id)
    return {"recorded": True}


@router.patch("/nodes/{node_id}/checklist", response_model=RoadmapResponse)
def patch_node_checklist(
    node_id: str,
    body: ChecklistToggleRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> RoadmapResponse:
    return roadmap_service.toggle_checklist_item(
        db,
        external_id,
        node_id,
        body.item_type,
        body.item_id,
        body.done,
        body.roadmap_id,
    )
