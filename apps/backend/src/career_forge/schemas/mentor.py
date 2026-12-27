"""Mentor contracts — the whole Roadmap (HAC-13, LABS01-251)."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from career_forge.schemas.assistant import AssistantRequest


class ReviewSuggestion(BaseModel):
    """A Node worth reviewing, and the attempt that says so. She may ignore it."""

    key: str
    node_id: str
    node_title: str
    score: int | None = None
    attempted_at: datetime | None = None
    gaps: list[str] = Field(default_factory=list)


class MentorContextSnapshot(BaseModel):
    """What the learner did on this Roadmap. Nothing from anybody else."""

    roadmap_title: str = ""
    skills: list[str] = Field(default_factory=list, description="'title: status', in order")
    next_title: str | None = None
    recent_gaps: list[str] = Field(default_factory=list)
    recent_strengths: list[str] = Field(default_factory=list)
    validation_count: int = 0
    last_validation_feedback: str | None = None
    suggestions: list[ReviewSuggestion] = Field(default_factory=list)


class DismissSuggestionRequest(BaseModel):
    user_id: str = "demo-ana"
    roadmap_id: uuid.UUID | None = None
    key: str = Field(min_length=1, max_length=160)


class MentorRequest(AssistantRequest):
    pass


class MentorResponse(BaseModel):
    reply: str
    context_snapshot: MentorContextSnapshot


class MentorRunResponse(BaseModel):
    run_id: str
    status: str
    mentor: MentorResponse
    conversation_id: str
