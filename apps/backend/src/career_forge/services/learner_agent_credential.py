"""List, revoke, and authenticate a Learner agent credential (ADR-011).

A Coding agent connect grants the credential. The browser access JWT cannot
collect the secret.
"""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.oauth_authorization import OAuthAuthorization
from career_forge.db.models.user import User
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import BadRequestError, DomainError, NotFoundError
from career_forge.services.account_lock import lock_active_account

_SECRET_PREFIX = "cfag_"


class LearnerAgentCredentialRejected(DomainError):
    status_code = 401

    def __init__(self) -> None:
        super().__init__("Learner agent credential required")


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _new_secret() -> str:
    return _SECRET_PREFIX + secrets.token_urlsafe(32)


def _user(session: Session, external_id: str) -> User:
    user = get_by_external_id(session, external_id)
    if user is None:
        raise BadRequestError("Email identity required")
    return user


def issue_credential(
    session: Session,
    *,
    external_id: str,
    name: str,
) -> tuple[LearnerAgentCredential, str]:
    """Mint a credential for the signed-in Email identity and return the secret once."""
    user = _user(session, external_id)
    if not user.email:
        raise BadRequestError("Email identity required")
    cleaned = name.strip()
    if not cleaned or len(cleaned) > 80:
        raise BadRequestError("Name the Coding agent")
    row, secret = grant_credential(session, user=user, name=cleaned)
    session.commit()
    session.refresh(row)
    return row, secret


def grant_credential(
    session: Session,
    *,
    user: User,
    name: str,
) -> tuple[LearnerAgentCredential, str]:
    """Mint a credential for an Email identity. The caller hands the secret to the opener."""
    lock_active_account(session, user.id)
    secret = _new_secret()
    row = LearnerAgentCredential(
        user_id=user.id,
        name=name,
        secret_hash=_hash(secret),
    )
    session.add(row)
    session.flush()
    return row, secret


def list_credentials(
    session: Session,
    *,
    external_id: str,
) -> list[LearnerAgentCredential]:
    user = _user(session, external_id)
    return list(
        session.scalars(
            select(LearnerAgentCredential)
            .where(
                LearnerAgentCredential.user_id == user.id,
                LearnerAgentCredential.revoked_at.is_(None),
            )
            .order_by(
                LearnerAgentCredential.created_at.asc(),
                LearnerAgentCredential.id.asc(),
            ),
        ).all(),
    )


def revoke_credential(
    session: Session,
    *,
    external_id: str,
    credential_id: uuid.UUID,
) -> None:
    user = _user(session, external_id)
    row = session.get(LearnerAgentCredential, credential_id)
    if row is None or row.user_id != user.id or row.revoked_at is not None:
        raise NotFoundError("Learner agent credential not found")
    row.revoked_at = datetime.now(UTC)
    session.commit()


def revoke_all_credentials(session: Session, *, user_id: uuid.UUID) -> int:
    """Revoke this owner's live credentials within the caller's transaction.

    A connect visit still in progress ends too. Otherwise an allowed code could
    become a new credential after the learner revoked everything.
    """
    session.execute(select(User.id).where(User.id == user_id).with_for_update())
    now = datetime.now(UTC)
    session.execute(
        update(OAuthAuthorization)
        .where(
            OAuthAuthorization.user_id == user_id,
            OAuthAuthorization.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    result = session.execute(
        update(LearnerAgentCredential)
        .where(
            LearnerAgentCredential.user_id == user_id,
            LearnerAgentCredential.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    return result.rowcount


def revoke_my_credentials(session: Session, *, external_id: str) -> None:
    user = _user(session, external_id)
    revoke_all_credentials(session, user_id=user.id)
    session.commit()


def authenticate_secret(session: Session, secret: str) -> LearnerAgentCredential:
    """Accept a live secret. A browser JWT and a revoked secret both fail."""
    presented = secret.strip()
    if not presented.startswith(_SECRET_PREFIX):
        raise LearnerAgentCredentialRejected()
    row = session.scalar(
        select(LearnerAgentCredential).where(
            LearnerAgentCredential.secret_hash == _hash(presented),
            LearnerAgentCredential.revoked_at.is_(None),
        ),
    )
    if row is None:
        raise LearnerAgentCredentialRejected()
    return row


def record_use(session: Session, credential: LearnerAgentCredential) -> None:
    """Tell two authorizations of the same client apart. Once a minute is enough."""
    now = datetime.now(UTC)
    if credential.last_used_at is None or now - credential.last_used_at > timedelta(minutes=1):
        credential.last_used_at = now
        session.commit()


def learner_external_id(session: Session, secret: str) -> str:
    """The Email identity that owns this live Learner agent credential."""
    row = authenticate_secret(session, secret)
    user = session.get(User, row.user_id)
    if user is None or not user.external_id:
        raise LearnerAgentCredentialRejected()
    return user.external_id
