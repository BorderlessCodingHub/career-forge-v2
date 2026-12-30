"""Owner-only controls to withdraw permission to use learner data."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId, ReceiptExternalId
from career_forge.config import settings
from career_forge.db.models.user import User
from career_forge.db.session import get_db
from career_forge.schemas.assistant import Conversation, ConversationList
from career_forge.schemas.diagnosis_interview import CvSignals
from career_forge.schemas.privacy import (
    CvData,
    DeletionRequest,
    PrivacySettings,
    ReminderConsentRequest,
    ReminderSchedule,
)
from career_forge.services import conversations, cv_data, data_export, privacy

router = APIRouter()


def _settings(user: User) -> PrivacySettings:
    return PrivacySettings(
        study_reminders=user.study_reminders_consent_at is not None,
        reminder_schedule=ReminderSchedule(
            days=user.reminder_days, time=user.reminder_time, timezone=user.reminder_timezone,
        ) if user.reminder_days else None,
        deletion_requested_at=user.deletion_requested_at,
        deletion_completed_at=user.deletion_completed_at,
        deletion_within_days=settings.account_deletion_days,
        backups_kept_days=settings.backup_retention_days,
    )


@router.get("/privacy")
def read_privacy(external_id: ReceiptExternalId, db: Session = Depends(get_db)) -> PrivacySettings:
    return _settings(privacy.get_owner(db, external_id))


@router.patch("/privacy")
def update_privacy(
    body: ReminderConsentRequest, external_id: EmailExternalId, db: Session = Depends(get_db)
) -> PrivacySettings:
    sent = body.model_fields_set
    schedule = {"schedule": body.reminder_schedule} if "reminder_schedule" in sent else {}
    enabled = body.study_reminders if "study_reminders" in sent else None
    return _settings(privacy.set_reminder_consent(db, external_id, enabled, **schedule))


@router.post("/privacy/deletion-request")
def request_deletion(
    body: DeletionRequest, external_id: EmailExternalId, db: Session = Depends(get_db)
) -> PrivacySettings:
    return _settings(privacy.request_deletion(db, external_id))


@router.get("/privacy/cv")
def read_cv(external_id: EmailExternalId, db: Session = Depends(get_db)) -> CvData:
    return cv_data.read_cv_data(db, external_id)


@router.put("/privacy/cv")
def keep_cv(
    body: CvSignals, external_id: EmailExternalId, db: Session = Depends(get_db),
) -> CvData:
    return cv_data.keep_cv_data(db, external_id, body)


@router.delete("/privacy/cv", status_code=204)
def remove_cv(external_id: EmailExternalId, db: Session = Depends(get_db)) -> None:
    cv_data.remove_cv_data(db, external_id)


@router.get("/conversations")
def list_conversations(
    external_id: EmailExternalId, db: Session = Depends(get_db),
) -> ConversationList:
    user = privacy.get_owner(db, external_id)
    return ConversationList(items=conversations.list_conversations(db, user))


@router.delete("/conversations", status_code=204)
def delete_all_conversations(
    external_id: EmailExternalId, db: Session = Depends(get_db),
) -> None:
    conversations.delete_conversations(db, external_id)


@router.get("/conversations/{conversation_id}")
def read_conversation(
    conversation_id: str, external_id: EmailExternalId, db: Session = Depends(get_db),
) -> Conversation:
    return conversations.read_saved(db, external_id, conversation_id)


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation(
    conversation_id: str, external_id: EmailExternalId, db: Session = Depends(get_db),
) -> None:
    conversations.delete_conversations(db, external_id, conversation_id)


@router.get("/export", response_class=Response)
def export_my_data(external_id: EmailExternalId, db: Session = Depends(get_db)) -> Response:
    """A ZIP with her own copy: one JSON file and one to read."""
    return Response(
        content=data_export.export_archive(db, external_id),
        media_type="application/zip",
        headers={
            "Cache-Control": "private, no-store",
            "Content-Disposition": 'attachment; filename="career-forge.zip"',
        },
    )
