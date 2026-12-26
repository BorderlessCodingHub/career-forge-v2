"""Learner privacy settings contracts (LABS01-251)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, StrictBool, field_validator


class PrivacySettings(BaseModel):
    study_reminders: bool
    deletion_requested_at: datetime | None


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
