"""Coding agent Roadmap list and checklist (ADR-011). The read reuses the product Roadmap."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class AgentRoadmapSummary(BaseModel):
    title: str
    goal: str | None = None
    active: bool
    forged_at: datetime


class AgentRoadmapList(BaseModel):
    roadmaps: list[AgentRoadmapSummary] = Field(default_factory=list)


class AgentChecklistUpdate(BaseModel):
    """One Task or one Reference on the active Roadmap."""

    item_type: Literal["task", "reference"]
    item_id: str = Field(min_length=1)
    done: bool
