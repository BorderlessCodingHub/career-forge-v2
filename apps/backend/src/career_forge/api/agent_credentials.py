"""Learner routes for creating, listing, and revoking a Learner agent credential."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.schemas.learner_agent_credential import (
    AgentCredentialCreate,
    AgentCredentialCreated,
    AgentCredentialList,
    AgentCredentialProofSent,
    AgentCredentialSummary,
)
from career_forge.services.learner_agent_credential import (
    create_credential,
    list_credentials,
    request_proof_code,
    revoke_credential,
)

router = APIRouter()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip() or "unknown"
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.get("/agent-credentials", response_model=AgentCredentialList)
def get_agent_credentials(
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> AgentCredentialList:
    rows = list_credentials(db, external_id=external_id)
    return AgentCredentialList(
        credentials=[
            AgentCredentialSummary(id=row.id, name=row.name, created_at=row.created_at)
            for row in rows
        ],
    )


@router.post("/agent-credentials/otp", response_model=AgentCredentialProofSent)
def post_agent_credential_otp(
    request: Request,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> AgentCredentialProofSent:
    expires_in = request_proof_code(
        db,
        external_id=external_id,
        client_ip=_client_ip(request),
    )
    return AgentCredentialProofSent(expires_in=expires_in)


@router.post("/agent-credentials", response_model=AgentCredentialCreated)
def post_agent_credential(
    body: AgentCredentialCreate,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> AgentCredentialCreated:
    row, secret = create_credential(
        db,
        external_id=external_id,
        name=body.name,
        password=body.password,
        code=body.code,
    )
    return AgentCredentialCreated(id=row.id, name=row.name, secret=secret)


@router.delete("/agent-credentials/{credential_id}", status_code=204)
def delete_agent_credential(
    credential_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> Response:
    revoke_credential(db, external_id=external_id, credential_id=credential_id)
    return Response(status_code=204)
