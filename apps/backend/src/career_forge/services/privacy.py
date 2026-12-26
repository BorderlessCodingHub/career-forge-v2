"""Consent and withdrawal of disclosures, serialized on the owner's record."""

from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from career_forge.db.models.forge_access_token import ROLE_SHARE, ForgeAccessToken
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.user import User
from career_forge.errors import ConflictError, NotFoundError
from career_forge.services.learner_agent_credential import revoke_all_credentials


def owner(session: Session, external_id: str, *, lock: bool = False) -> User:
    query = select(User).where(User.external_id == external_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    user = session.scalar(query)
    if user is None:
        raise NotFoundError("Learner not found")
    return user


def set_reminder_consent(session: Session, external_id: str, enabled: bool) -> User:
    user = owner(session, external_id, lock=True)
    if enabled and user.deletion_requested_at is not None:
        raise ConflictError("Account deletion pending")
    user.study_reminders_consent_at = datetime.now(UTC) if enabled else None
    session.commit()
    return user


def request_deletion(session: Session, external_id: str) -> User:
    """Receipt and withdrawal take effect together, even if the client retries."""
    user = owner(session, external_id, lock=True)
    now = datetime.now(UTC)
    user.deletion_requested_at = user.deletion_requested_at or now
    user.study_reminders_consent_at = None
    owned = select(ForgeArtifact.id).where(ForgeArtifact.user_id == user.id)
    session.execute(
        update(ForgeAccessToken)
        .where(
            ForgeAccessToken.artifact_id.in_(owned),
            ForgeAccessToken.role == ROLE_SHARE,
            ForgeAccessToken.revoked_at.is_(None),
        )
        .values(revoked_at=now, shared_snapshot=None)
    )
    revoke_all_credentials(session, user_id=user.id)
    session.commit()
    return user
