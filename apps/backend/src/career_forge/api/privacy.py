"""Owner-only controls to withdraw permission to use learner data."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.models.user import User
from career_forge.db.session import get_db
from career_forge.schemas.privacy import (
    DeletionRequest,
    PrivacySettings,
    ReminderConsentRequest,
)
from career_forge.services import privacy

router = APIRouter()


def _settings(user: User) -> PrivacySettings:
    return PrivacySettings(
        study_reminders=user.study_reminders_consent_at is not None,
        deletion_requested_at=user.deletion_requested_at,
    )


@router.get("/privacy")
def read_privacy(external_id: EmailExternalId, db: Session = Depends(get_db)) -> PrivacySettings:
    return _settings(privacy.get_owner(db, external_id))


@router.patch("/privacy")
def update_privacy(
    body: ReminderConsentRequest, external_id: EmailExternalId, db: Session = Depends(get_db)
) -> PrivacySettings:
    return _settings(privacy.set_reminder_consent(db, external_id, body.study_reminders))


@router.post("/privacy/deletion-request")
def request_deletion(
    body: DeletionRequest, external_id: EmailExternalId, db: Session = Depends(get_db)
) -> PrivacySettings:
    return _settings(privacy.request_deletion(db, external_id))
