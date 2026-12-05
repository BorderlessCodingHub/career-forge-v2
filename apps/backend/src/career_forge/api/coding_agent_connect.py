"""Coding agent connect. The browser access JWT is not the claim."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.services.coding_agent_connect import allow_visit, open_visit, read_visit

router = APIRouter()
learner_router = APIRouter()


class CodingAgentConnectOpen(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=1, max_length=80)


class CodingAgentConnectOpened(BaseModel):
    id: str
    name: str
    claim: str
    visit_path: str


@router.post("/connect", response_model=CodingAgentConnectOpened)
def post_coding_agent_connect(
    body: CodingAgentConnectOpen,
    db: Session = Depends(get_db),
) -> CodingAgentConnectOpened:
    row, claim = open_visit(db, name=body.name)
    return CodingAgentConnectOpened(
        id=str(row.id),
        name=row.name,
        claim=claim,
        visit_path=f"/coding-agent/connect/{row.id}",
    )


class CodingAgentConnectVisit(BaseModel):
    id: uuid.UUID
    name: str
    email: str


class CodingAgentConnectAllowed(BaseModel):
    name: str
    email: str


@learner_router.get("/agent-connects/{visit_id}", response_model=CodingAgentConnectVisit)
def get_coding_agent_connect(
    visit_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> CodingAgentConnectVisit:
    row, email = read_visit(db, external_id=external_id, visit_id=visit_id)
    return CodingAgentConnectVisit(id=row.id, name=row.name, email=email)


@learner_router.post(
    "/agent-connects/{visit_id}/allow",
    response_model=CodingAgentConnectAllowed,
)
def post_coding_agent_connect_allow(
    visit_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> CodingAgentConnectAllowed:
    name, email = allow_visit(db, external_id=external_id, visit_id=visit_id)
    return CodingAgentConnectAllowed(name=name, email=email)
