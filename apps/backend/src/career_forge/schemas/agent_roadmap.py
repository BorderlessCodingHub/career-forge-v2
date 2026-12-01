"""Coding agent Roadmap list (LABS01-235). The read reuses the product Roadmap."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class AgentRoadmapSummary(BaseModel):
    title: str
    goal: str | None = None
    active: bool
    forged_at: datetime


class AgentRoadmapList(BaseModel):
    roadmaps: list[AgentRoadmapSummary] = Field(default_factory=list)
