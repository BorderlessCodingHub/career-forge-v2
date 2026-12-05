"""Learner agent credential routes. The browser access JWT is not one."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from career_forge.db.session import get_db
from career_forge.errors import DomainError
from career_forge.schemas.agent_roadmap import AgentChecklistUpdate, AgentRoadmapList
from career_forge.schemas.learner_agent_credential import AgentCredentialIdentity
from career_forge.schemas.roadmap import RoadmapResponse
from career_forge.services import agent_roadmap as agent_roadmap_service
from career_forge.services.learner_agent_credential import (
    LearnerAgentCredentialRejected,
    authenticate_secret,
    learner_external_id,
)

router = APIRouter()


def _presented_secret(request: Request) -> str:
    header = request.headers.get("authorization") or request.headers.get("Authorization")
    if not header or not header.lower().startswith("bearer "):
        raise LearnerAgentCredentialRejected()
    token = header[7:].strip()
    if not token:
        raise LearnerAgentCredentialRejected()
    return token


@router.get("/credential", response_model=AgentCredentialIdentity)
def read_agent_credential(
    request: Request,
    db: Session = Depends(get_db),
) -> AgentCredentialIdentity:
    row = authenticate_secret(db, _presented_secret(request))
    return AgentCredentialIdentity(id=row.id, name=row.name)


@router.get("/roadmaps", response_model=AgentRoadmapList)
def list_agent_roadmaps(
    request: Request,
    db: Session = Depends(get_db),
) -> AgentRoadmapList:
    external_id = learner_external_id(db, _presented_secret(request))
    return AgentRoadmapList(
        roadmaps=agent_roadmap_service.list_saved_roadmaps(db, external_id),
    )


@router.get("/roadmap", response_model=RoadmapResponse)
def read_active_agent_roadmap(
    request: Request,
    db: Session = Depends(get_db),
) -> RoadmapResponse:
    external_id = learner_external_id(db, _presented_secret(request))
    return agent_roadmap_service.read_active_roadmap(db, external_id)


@router.patch("/roadmap/nodes/{node_id}/checklist", response_model=RoadmapResponse)
def update_agent_checklist(
    node_id: str,
    body: AgentChecklistUpdate,
    request: Request,
    db: Session = Depends(get_db),
) -> RoadmapResponse:
    external_id = learner_external_id(db, _presented_secret(request))
    try:
        return agent_roadmap_service.update_checklist_item(
            db,
            external_id,
            node_id,
            body.item_type,
            body.item_id,
            body.done,
        )
    except DomainError:
        db.rollback()
        raise
