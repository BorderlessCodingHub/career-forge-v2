"""Open a Coding agent connect. The claim stays with the agent that opened it."""

from __future__ import annotations

import hashlib
import secrets
import uuid

from sqlalchemy.orm import Session

from career_forge.db.models.coding_agent_connect import CodingAgentConnect
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import BadRequestError, NotFoundError
from career_forge.services.learner_agent_credential import (
    LearnerAgentCredentialRejected,
    grant_credential,
)

_NAME_REQUIRED = "Name the credential"
_CLAIM_PREFIX = "cfvisit_"


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _clean_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned or len(cleaned) > 80:
        raise BadRequestError(_NAME_REQUIRED)
    return cleaned


def open_visit(session: Session, *, name: str) -> tuple[CodingAgentConnect, str]:
    """Record a visit under the name the Coding agent claims. Return the claim once."""
    claim = _CLAIM_PREFIX + secrets.token_urlsafe(32)
    row = CodingAgentConnect(name=_clean_name(name), claim_hash=_hash(claim))
    session.add(row)
    session.commit()
    session.refresh(row)
    return row, claim


def read_visit(
    session: Session,
    *,
    external_id: str,
    visit_id: uuid.UUID,
) -> tuple[CodingAgentConnect, str]:
    """The visit as the signed-in Email identity sees it: claimed name and her email."""
    user = get_by_external_id(session, external_id)
    if user is None or not user.email:
        raise BadRequestError("Email identity required")
    row = session.get(CodingAgentConnect, visit_id)
    if row is None:
        raise NotFoundError("Coding agent connect not found")
    return row, user.email


def allow_visit(
    session: Session,
    *,
    external_id: str,
    visit_id: uuid.UUID,
) -> tuple[str, str]:
    """Grant the credential to this Email identity. The secret stays off this response."""
    user = get_by_external_id(session, external_id)
    if user is None or not user.email:
        raise BadRequestError("Email identity required")
    row = session.get(CodingAgentConnect, visit_id)
    if row is None:
        raise NotFoundError("Coding agent connect not found")
    if row.credential_id is None:
        credential, secret = grant_credential(session, user=user, name=row.name)
        row.credential_id = credential.id
        row.pending_secret = secret
        session.commit()
    return row.name, user.email


def collect_secret(
    session: Session,
    *,
    visit_id: uuid.UUID,
    claim: str,
) -> tuple[uuid.UUID, str, str]:
    """Hand the secret to the claim that opened the visit, then forget the copy."""
    row = session.get(CodingAgentConnect, visit_id)
    presented = claim.strip()
    if (
        row is None
        or not presented
        or row.claim_hash != _hash(presented)
        or row.credential_id is None
        or not row.pending_secret
    ):
        raise LearnerAgentCredentialRejected()
    secret = row.pending_secret
    credential_id = row.credential_id
    name = row.name
    row.pending_secret = None
    session.commit()
    return credential_id, name, secret
