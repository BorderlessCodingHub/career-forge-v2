"""Study desk HTTP routes (LABS01-251)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.schemas.study import (
    Evidence,
    EvidenceCreate,
    EvidenceDraft,
    EvidenceList,
    StudyDesk,
    StudyPosition,
    StudyPositionUpdate,
)
from career_forge.services import study as study_service
from career_forge.services.roadmap import learner_node, learner_roadmap

router = APIRouter()


@router.get("/desk", response_model=StudyDesk)
def get_desk(
    external_id: EmailExternalId,
    node_id: str | None = Query(None),
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> StudyDesk:
    """One Node to study. Without a Node, the one where she stopped."""
    return study_service.open_desk(db, external_id, roadmap_id, node_id)


@router.put("/position", response_model=StudyPosition)
def put_position(
    body: StudyPositionUpdate,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> StudyPosition:
    return study_service.save_position(db, body.model_copy(update={"user_id": external_id}))


@router.get("/evidence", response_model=EvidenceList)
def get_evidence(
    external_id: EmailExternalId,
    node_id: str | None = Query(None, min_length=1),
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> EvidenceList:
    """Evidence of one Node. Without a Node, of the whole Roadmap."""
    if node_id is None:
        on = learner_roadmap(db, external_id, roadmap_id)
        return study_service.list_roadmap_evidence(db, on)
    target = learner_node(db, external_id, node_id, roadmap_id)
    return study_service.list_evidence(db, target)


@router.post("/evidence", response_model=Evidence, status_code=201)
def post_evidence(
    body: EvidenceCreate,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> Evidence:
    return study_service.add_evidence(db, body.model_copy(update={"user_id": external_id}))


@router.put("/evidence/{evidence_id}", response_model=Evidence)
def put_evidence(
    evidence_id: uuid.UUID,
    body: EvidenceDraft,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> Evidence:
    return study_service.edit_evidence(db, external_id, evidence_id, body)


@router.delete("/evidence/{evidence_id}", status_code=204)
def delete_evidence(
    evidence_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> None:
    study_service.delete_evidence(db, external_id, evidence_id)
