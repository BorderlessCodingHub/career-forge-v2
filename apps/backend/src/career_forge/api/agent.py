"""Authenticate a Learner agent credential. The browser access JWT is not one."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from career_forge.db.session import get_db
from career_forge.schemas.learner_agent_credential import AgentCredentialIdentity
from career_forge.services.learner_agent_credential import (
    LearnerAgentCredentialRejected,
    authenticate_secret,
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
