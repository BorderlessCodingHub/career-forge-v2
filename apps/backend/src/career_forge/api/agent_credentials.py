"""Learner routes for listing and revoking a Learner agent credential.

The access JWT cannot collect a secret. A Coding agent connect does that.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.errors import BadRequestError
from career_forge.schemas.learner_agent_credential import (
    AgentCredentialList,
    AgentCredentialSummary,
)
from career_forge.services.learner_agent_credential import (
    list_credentials,
    revoke_credential,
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
            AgentCredentialSummary(id=row.id, name=row.name, created_at=row.created_at)
            for row in rows
        ],
    )


@router.post("/agent-credentials/otp")
def post_agent_credential_otp(external_id: EmailExternalId) -> None:
    """An email code is not a way to collect a secret."""
    del external_id
    raise BadRequestError(_CANNOT_COLLECT)


@router.post("/agent-credentials")
def post_agent_credential(external_id: EmailExternalId) -> None:
    """A password on this route is not a way to collect a secret."""
    del external_id
    raise BadRequestError(_CANNOT_COLLECT)


@router.delete("/agent-credentials/{credential_id}", status_code=204)
def delete_agent_credential(
    credential_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> Response:
    revoke_credential(db, external_id=external_id, credential_id=credential_id)
    return Response(status_code=204)
