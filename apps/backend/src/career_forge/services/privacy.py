"""Consent and withdrawal of disclosures, serialized on the owner's record."""

from __future__ import annotations

from datetime import UTC, datetime
from types import EllipsisType

from sqlalchemy.orm import Session

from career_forge.db.models.user import User
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import ConflictError, NotFoundError
from career_forge.schemas.privacy import ReminderSchedule
from career_forge.services.forge_access_tokens import revoke_account_links
from career_forge.services.learner_agent_credential import revoke_all_credentials


def get_owner(session: Session, external_id: str, *, lock: bool = False) -> User:
    user = get_by_external_id(session, external_id, lock=lock)
    if user is None:
        raise NotFoundError("Learner not found")
    return user


def set_reminder_consent(
    session: Session,
    external_id: str,
    enabled: bool | None = None,
    *,
    schedule: ReminderSchedule | None | EllipsisType = ...,
) -> User:
    """None leaves the consent, and an omitted schedule leaves the days."""
    user = get_owner(session, external_id, lock=True)
    if enabled and user.deletion_requested_at is not None:
        raise ConflictError("Account deletion pending")
    if enabled is False:
        user.study_reminders_consent_at = None
    elif enabled and user.study_reminders_consent_at is None:
        user.study_reminders_consent_at = datetime.now(UTC)
    if schedule is not ...:
        user.reminder_days = schedule.days if schedule else None
        user.reminder_time = schedule.time if schedule else None
        user.reminder_timezone = schedule.timezone if schedule else None
    session.commit()
    return user


def request_deletion(session: Session, external_id: str) -> User:
    """Receipt and withdrawal take effect together, even if the client retries."""
    user = get_owner(session, external_id, lock=True)
    user.deletion_requested_at = user.deletion_requested_at or datetime.now(UTC)
    user.study_reminders_consent_at = None
    revoke_account_links(session, user_id=user.id)
    revoke_all_credentials(session, user_id=user.id)
    session.commit()
    return user
