"""Schemas for share / resume forge deep-links (CAR-27 / CAR-47)."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ForgeLinkMintResponse(BaseModel):
    token: str = Field(min_length=1)
    path: str = Field(min_length=1)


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
