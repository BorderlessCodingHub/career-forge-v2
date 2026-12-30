"""Learner privacy settings contracts (LABS01-251)."""

from __future__ import annotations

from datetime import datetime, time
from typing import Annotated
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field, StrictBool, field_validator, model_validator

from career_forge.schemas.diagnosis_interview import CvSignals


class ReminderSchedule(BaseModel, extra="forbid"):
    """Days and local time from which the one reminder of a pause may be sent."""

    days: list[Annotated[int, Field(strict=True, ge=0, le=6)]] = Field(
        min_length=1, max_length=7, description="0 is Monday",
    )
    time: time
    timezone: str = Field(min_length=1, max_length=64)

    @field_validator("days")
    @classmethod
    def in_order(cls, value: list[int]) -> list[int]:
        return sorted(set(value))

    @field_validator("time")
    @classmethod
    def local_minute(cls, value: time) -> time:
        if value.tzinfo is not None:
            raise ValueError("The time is local to the timezone")
        return value.replace(second=0, microsecond=0)

    @field_validator("timezone")
    @classmethod
    def known_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (KeyError, ValueError, OSError) as error:
            raise ValueError("Unknown timezone") from error
        return value


class PrivacySettings(BaseModel):
    study_reminders: bool
    reminder_schedule: ReminderSchedule | None = None
    deletion_requested_at: datetime | None
    deletion_completed_at: datetime | None
    deletion_within_days: int | None = Field(
        default=None, description="Term to erase the account. None while the team has not set it",
    )
    backups_kept_days: int | None = Field(
        default=None, description="How long a backup may still hold it. None while not set",
    )


class ReminderConsentRequest(BaseModel, extra="forbid"):
    """A field left out stays as it is."""

    study_reminders: StrictBool = False
    # Null goes back to any day, any time.
    reminder_schedule: ReminderSchedule | None = None

    @model_validator(mode="after")
    def require_a_change(self) -> ReminderConsentRequest:
        if not self.model_fields_set:
            raise ValueError("Nothing to change")
        return self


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
