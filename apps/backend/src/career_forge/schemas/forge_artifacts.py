"""Schemas for /me/forges (CAR-25)."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ForgeMilestone(BaseModel):
    """The last skill validated on a Roadmap."""

    node_id: str
    title: str
    validated_at: datetime


class ForgeArtifactSummary(BaseModel):
    """List item — never exposes internal BIGSERIAL id."""

    public_id: UUID
    goal_id: str | None = None
    title: str
    is_active: bool
    created_at: datetime
    graph_run_id: str = Field(min_length=1)
    skills: int
    validated: int
    # None when the Roadmap has no study items.
    study_pct: int | None = None
    last_milestone: ForgeMilestone | None = None


class ForgeArtifactListResponse(BaseModel):
    items: list[ForgeArtifactSummary]


class ForgeArtifactUpdateRequest(BaseModel):
    """PATCH /me/forges/{public_id} — user-editable title (CAR-29)."""

    title: str = Field(min_length=1, max_length=200)
