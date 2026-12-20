"""Schemas for email OTP IdP (CAR-44)."""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_DEMO_EMAIL_SUFFIX = "@demo.careerforge.local"
_OTP_CODE_RE = re.compile(r"^\d{6}$")


def _normalize_identity_email(value: str) -> str:
    cleaned = value.strip().lower()
    if not _EMAIL_RE.match(cleaned):
        raise ValueError("invalid email address")
    if cleaned.endswith(_DEMO_EMAIL_SUFFIX):
        raise ValueError("demo synthetic emails are not allowed")
    return cleaned


class OtpRequestBody(BaseModel):
    email: str = Field(min_length=3, max_length=255)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return _normalize_identity_email(value)


class OtpRequestResponse(BaseModel):
    ok: bool = True
    email: str
    expires_in: int


class OtpVerifyBody(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    code: str = Field(min_length=6, max_length=6)
    external_id: str | None = Field(default=None, max_length=64)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return _normalize_identity_email(value)

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        cleaned = value.strip()
        if not _OTP_CODE_RE.match(cleaned):
            raise ValueError("code must be 6 digits")
        return cleaned


class OtpVerifyResponse(BaseModel):
    status: Literal["promoted"] = "promoted"
    token_type: str = "bearer"
    external_id: str
    provider: str
    expires_in: int


class AccountSignupBody(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=1024, repr=False)
    phone: str | None = Field(default=None, max_length=32)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("name is required")
        if len(cleaned) > 120:
            raise ValueError("name is too long")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return _normalize_identity_email(value)

    @field_validator("phone")
    @classmethod
    def normalize_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class AccountEmailBody(BaseModel):
    email: str = Field(min_length=3, max_length=255)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return _normalize_identity_email(value)


class AccountAckResponse(BaseModel):
    ok: bool = True
    email: str


class AccountForgotResponse(BaseModel):
    ok: bool = True


class AccountTokenBody(BaseModel):
    token: str = Field(min_length=1, max_length=512)


class AccountResetBody(BaseModel):
    token: str = Field(min_length=1, max_length=512)
    password: str = Field(min_length=1, max_length=1024, repr=False)


class SigninBody(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=1024, repr=False)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return _normalize_identity_email(value)


class SigninResponse(BaseModel):
    token_type: str = "bearer"
    external_id: str
    provider: Literal["email"] = "email"
    expires_in: int


class SessionProbeResponse(BaseModel):
    external_id: str


class IdentityModeResponse(BaseModel):
    email_otp_required: bool
    method: Literal["email_otp", "pilot_enter", "borderless_password"]
    signup_url: str = ""
    forgot_password_url: str = ""
    borderless_oauth: bool = False


class PilotEnterBody(BaseModel):
    email: str = Field(min_length=1, max_length=255)
    external_id: str | None = Field(default=None, max_length=64)
