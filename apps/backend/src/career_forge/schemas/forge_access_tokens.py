"""Schemas for share / resume forge deep-links (CAR-27 / CAR-47)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class ForgeLinkMintResponse(BaseModel):
    token: str = Field(min_length=1)
    path: str = Field(min_length=1)


class ForgeShareMintRequest(BaseModel, extra="forbid"):
    expires_in_days: Literal[1, 7, 30] = 7

    @field_validator("expires_in_days", mode="before")
    @classmethod
    def require_integer_days(cls, value: object) -> int:
        # Literal[1] alone also accepts JSON true.
        if type(value) is not int:
            raise ValueError("Expiry must be an integer number of days")
        return value


class ForgeShareMintResponse(ForgeLinkMintResponse):
    id: int
    created_at: datetime
    expires_at: datetime


class ForgeShareSummary(BaseModel):
    id: int
    forge_public_id: UUID
    forge_title: str
    created_at: datetime
    expires_at: datetime
    is_legacy: bool


class ForgeShareListResponse(BaseModel):
    items: list[ForgeShareSummary]


class ForgeShareRevokeResponse(BaseModel):
    revoked: int = Field(ge=0)


class ResumeConsumeResponse(BaseModel):
    token_type: str = "bearer"
    external_id: str
    conflict: bool = False


class ResumeEmailResponse(BaseModel):
    ok: bool = True
    email: str = Field(min_length=1)
    path: str = Field(min_length=1)
