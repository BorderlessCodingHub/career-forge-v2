"""Open a Coding agent connect. The claim stays with the agent that opened it."""

from __future__ import annotations

import hashlib
import secrets

from sqlalchemy.orm import Session

from career_forge.db.models.coding_agent_connect import CodingAgentConnect
from career_forge.errors import BadRequestError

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
