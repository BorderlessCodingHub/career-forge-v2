"""Coding agent connect. The browser access JWT is not the claim."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.services.coding_agent_connect import (
    allow_visit,
    collect_secret,
    open_visit,
    leave_visit,
    read_visit,
    refuse_visit,
)
from career_forge.services.learner_agent_credential import LearnerAgentCredentialRejected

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
    adding_another: bool


class CodingAgentConnectAllowed(BaseModel):
    name: str
    email: str


class CodingAgentConnectSecret(BaseModel):
    id: uuid.UUID
    name: str
    secret: str


def _presented_browser(request: Request) -> str | None:
    raw = request.headers.get("x-career-forge-browser")
    if raw is None:
        return None
    cleaned = raw.strip()
    return cleaned or None


def _presented_claim(request: Request) -> str:
    header = request.headers.get("authorization") or request.headers.get("Authorization")
    if not header or not header.lower().startswith("bearer "):
        raise LearnerAgentCredentialRejected()
    token = header[7:].strip()
    if not token:
        raise LearnerAgentCredentialRejected()
    return token


@learner_router.get("/agent-connects/{visit_id}", response_model=CodingAgentConnectVisit)
def get_coding_agent_connect(
    visit_id: uuid.UUID,
    request: Request,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> CodingAgentConnectVisit:
    row, email, adding_another = read_visit(
        db,
        external_id=external_id,
        visit_id=visit_id,
        browser=_presented_browser(request),
    )
    return CodingAgentConnectVisit(
        id=row.id,
        name=row.name,
        email=email,
        adding_another=adding_another,
    )


@learner_router.post(
    "/agent-connects/{visit_id}/allow",
    response_model=CodingAgentConnectAllowed,
)
def post_coding_agent_connect_allow(
    visit_id: uuid.UUID,
    request: Request,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> CodingAgentConnectAllowed:
    name, email = allow_visit(
        db,
        external_id=external_id,
        visit_id=visit_id,
        browser=_presented_browser(request),
    )
    return CodingAgentConnectAllowed(name=name, email=email)


@learner_router.post(
    "/agent-connects/{visit_id}/refuse",
    response_model=CodingAgentConnectAllowed,
)
def post_coding_agent_connect_refuse(
    visit_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> CodingAgentConnectAllowed:
    name, email = refuse_visit(db, external_id=external_id, visit_id=visit_id)
    return CodingAgentConnectAllowed(name=name, email=email)


@learner_router.post(
    "/agent-connects/{visit_id}/leave",
    response_model=CodingAgentConnectAllowed,
)
def post_coding_agent_connect_leave(
    visit_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> CodingAgentConnectAllowed:
    name, email = leave_visit(db, external_id=external_id, visit_id=visit_id)
    return CodingAgentConnectAllowed(name=name, email=email)


@router.get("/connect/{visit_id}", response_model=CodingAgentConnectSecret)
def get_coding_agent_connect_secret(
    visit_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
) -> CodingAgentConnectSecret:
    credential_id, name, secret = collect_secret(
        db,
        visit_id=visit_id,
        claim=_presented_claim(request),
    )
    return CodingAgentConnectSecret(id=credential_id, name=name, secret=secret)
