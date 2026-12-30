"""Tutor contracts — one Node of one Roadmap (HAC-71, LABS01-251).

Distinct from the Mentor, who looks at the whole Roadmap.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from career_forge.schemas.assistant import AssistantRequest
from career_forge.schemas.study import EvidencePick

HelpLevel = Literal["hint", "example", "solution"]


class TutorReference(BaseModel):
    title: str
    url: str | None = None


class TutorContext(BaseModel):
    """Node grounding injected into tutor replies."""

    node_id: str | None = None
    node_title: str | None = None
    exercises: list[str] = Field(default_factory=list)
    key_concepts: list[str] = Field(default_factory=list)
    references: list[TutorReference] = Field(default_factory=list)
    open_gaps: list[str] = Field(default_factory=list)


class TutorRequest(AssistantRequest, EvidencePick):
    reviewed_at: dict[uuid.UUID, datetime] = Field(default_factory=dict, max_length=5)
    node_id: str = Field(min_length=1)
    help: HelpLevel = Field(default="hint", description="A solution only when she asks for one")
    evidence_ids: list[uuid.UUID] = Field(
        default_factory=list, max_length=5, description="Evidence she picked for this message",
    )


class TutorResponse(BaseModel):
    reply: str
    help: HelpLevel = "hint"
    references: list[str] = Field(default_factory=list)
    used_concepts: list[str] = Field(default_factory=list)
    context: TutorContext


class TutorRunResponse(BaseModel):
    run_id: str
    status: str
    tutor: TutorResponse
    conversation_id: str
