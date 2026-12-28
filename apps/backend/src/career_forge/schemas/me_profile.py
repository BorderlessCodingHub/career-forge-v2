"""Schemas for /me/profile + /me/email (CAR-29)."""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from career_forge.schemas.common import FreeText
from career_forge.schemas.diagnosis import DiagnosisResponse
from career_forge.schemas.diagnosis_interview import WeeklyHours, YearsXpRange
from career_forge.schemas.profile_diagnosis import DiagnosisMotorIntake

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_DEMO_EMAIL_SUFFIX = "@demo.careerforge.local"


class MeEmailUpdateRequest(BaseModel):
    """PATCH /me/email — optional recovery email (store only)."""

    email: str = Field(min_length=3, max_length=255)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("invalid email address")
        if cleaned.endswith(_DEMO_EMAIL_SUFFIX):
            raise ValueError("demo synthetic emails are not allowed")
        return cleaned


class MeEmailUpdateResponse(BaseModel):
    email: str


class MeLocaleUpdateRequest(BaseModel):
    """PATCH /me/locale — explicit learner catalog choice."""

    locale: Literal["en", "pt-BR"]


class MeLocaleUpdateResponse(BaseModel):
    locale: Literal["en", "pt-BR"]


class MeProfileUpdateRequest(BaseModel, extra="forbid", str_strip_whitespace=True):
    """PATCH /me/profile. A field left out stays as it is."""

    display_name: FreeText = Field(default="", min_length=1, max_length=45)
    motivation: FreeText = Field(default="", min_length=1, max_length=280)
    years_xp: YearsXpRange | None = None
    weekly_hours: WeeklyHours | None = None


class MeProfileResponse(BaseModel):
    """Bearer principal profile + confirmed diagnosis for re-forge (CAR-29)."""

    external_id: str
    # None while nobody told us her name.
    display_name: str | None = None
    email: str | None = None
    membership_label: Literal["base", "psp", "external"] = "external"
    membership_entitled: bool = False
    billing_entitled: bool = False
    checkout_available: bool = False
    has_diagnosis: bool = False
    diagnosis: DiagnosisResponse | None = None
    intake: DiagnosisMotorIntake | None = None
    ui_locale: Literal["en", "pt-BR"] | None = None
