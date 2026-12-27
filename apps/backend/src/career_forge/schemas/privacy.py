"""Learner privacy settings contracts (LABS01-251)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field, StrictBool, field_validator

from career_forge.schemas.diagnosis_interview import CvSignals


class PrivacySettings(BaseModel):
    study_reminders: bool
    deletion_requested_at: datetime | None
    deletion_completed_at: datetime | None
    deletion_within_days: int | None = Field(
        default=None, description="Term to erase the account. None while the team has not set it",
    )
    backups_kept_days: int | None = Field(
        default=None, description="How long a backup may still hold it. None while not set",
    )


class ReminderConsentRequest(BaseModel, extra="forbid"):
    study_reminders: StrictBool


class DeletionRequest(BaseModel, extra="forbid"):
    confirm: StrictBool

    @field_validator("confirm")
    @classmethod
    def require_confirmation(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Explicit confirmation required")
        return value


class CvData(BaseModel):
    """What was read in the résumé and is still kept."""

    confirmed: CvSignals | None = None
    # Read in an interview she has not confirmed yet.
    waiting: CvSignals | None = None
