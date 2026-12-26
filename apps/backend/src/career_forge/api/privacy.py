"""Owner-only controls to withdraw permission to use learner data."""

from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, StrictBool, field_validator
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.models.user import User
from career_forge.db.session import get_db
from career_forge.services import privacy

router = APIRouter()


class PrivacySettings(BaseModel):
    study_reminders: bool
    deletion_requested_at: datetime | None


def _settings(user: User) -> PrivacySettings:
    return PrivacySettings(
        study_reminders=user.study_reminders_consent_at is not None,
        deletion_requested_at=user.deletion_requested_at,
    )


@router.get("/privacy")
def read_privacy(external_id: EmailExternalId, db: Session = Depends(get_db)) -> PrivacySettings:
    return _settings(privacy.owner(db, external_id))


class ReminderConsent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    study_reminders: StrictBool


@router.patch("/privacy")
def update_privacy(
    body: ReminderConsent, external_id: EmailExternalId, db: Session = Depends(get_db)
) -> PrivacySettings:
    return _settings(privacy.set_reminder_consent(db, external_id, body.study_reminders))


class DeletionConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirm: StrictBool

    @field_validator("confirm")
    @classmethod
    def require_confirmation(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Explicit confirmation required")
        return value


@router.post("/privacy/deletion-request")
def request_deletion(
    body: DeletionConfirmation, external_id: EmailExternalId, db: Session = Depends(get_db)
) -> PrivacySettings:
    return _settings(privacy.request_deletion(db, external_id))
