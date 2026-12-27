"""Learner routes for creating, listing, and revoking a Learner agent credential.

The create response is the only one that returns the secret.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.errors import BadRequestError
from career_forge.schemas.learner_agent_credential import (
    AgentCredentialCreate,
    AgentCredentialCreated,
    AgentCredentialList,
    AgentCredentialSummary,
)
from career_forge.services.learner_agent_credential import (
    issue_credential,
    list_credentials,
    revoke_credential,
    revoke_my_credentials,
)

router = APIRouter()

_CANNOT_COLLECT = "A browser access JWT cannot collect a Learner agent credential"


@router.get("/agent-credentials", response_model=AgentCredentialList)
def get_agent_credentials(
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> AgentCredentialList:
    rows = list_credentials(db, external_id=external_id)
    return AgentCredentialList(
        credentials=[
            AgentCredentialSummary(
                id=row.id,
                name=row.name,
                created_at=row.created_at,
                last_used_at=row.last_used_at,
            )
            for row in rows
        ],
    )


@router.post("/agent-credentials/otp")
def post_agent_credential_otp(external_id: EmailExternalId) -> None:
    """An email code is not a way to collect a secret."""
    del external_id
    raise BadRequestError(_CANNOT_COLLECT)


@router.post("/agent-credentials", response_model=AgentCredentialCreated)
def post_agent_credential(
    body: AgentCredentialCreate,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> AgentCredentialCreated:
    """The signed-in page receives the secret once. Later reads do not."""
    row, secret = issue_credential(db, external_id=external_id, name=body.name)
    return AgentCredentialCreated(
        id=row.id,
        name=row.name,
        secret=secret,
        created_at=row.created_at,
    )


@router.delete("/agent-credentials", status_code=204)
def delete_agent_credentials(
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> Response:
    revoke_my_credentials(db, external_id=external_id)
    return Response(status_code=204)


@router.delete("/agent-credentials/{credential_id}", status_code=204)
def delete_agent_credential(
    credential_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> Response:
    revoke_credential(db, external_id=external_id, credential_id=credential_id)
    return Response(status_code=204)
