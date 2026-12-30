"""Mentor report contracts — HAC-15."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from career_forge.schemas.common import ValidationStatus
from career_forge.schemas.validation import PASS_THRESHOLD, CriterionScore, Modality


class MentorReportValidationEntry(BaseModel):
    """Single validation attempt with mentor-facing evidence."""

    attempt_id: uuid.UUID | None = None
    node_id: str
    node_title: str
    modality: Modality | None = Field(
        default=None, description="Unknown for attempts from before it was kept",
    )
    criteria: list[CriterionScore] = Field(default_factory=list)
    score: int = Field(ge=0, le=100)
    status: ValidationStatus
    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    mentor_summary: str = Field(description="Collapsed narrative for Borderless mentors")
    recommended_intervention: str = Field(
        description="Actionable next step for the mentor to assign",
    )
    validated_at: datetime | None = None


class MentorReportSkill(BaseModel):
    """Study progress and validated mastery of one Node. Neither implies the other."""

    node_id: str
    node_title: str
    validated: bool
    mastery_score: int = Field(ge=0, le=100)
    review_recommended: bool = False
    activities_completed: int = 0
    activities_total: int = 0


class MentorReportStudyEntry(BaseModel):
    node_id: str
    node_title: str
    completed_items: int


class MentorReportGapEntry(BaseModel):
    node_id: str
    node_title: str
    concept: str


class MentorReportResponse(BaseModel):
    """Aggregate learning evidence for Borderless mentors."""

    user_id: str
    display_name: str
    goal: str
    track_title: str
    profile_label: str
    roadmap_id: uuid.UUID | None = None
    pass_threshold: int = PASS_THRESHOLD
    skills: list[MentorReportSkill] = Field(default_factory=list)
    validations: list[MentorReportValidationEntry] = Field(default_factory=list)
    previous_history: list[MentorReportValidationEntry] = Field(
        default_factory=list,
        description="Attempts from before Roadmaps were kept apart that fit more than one",
    )
    previous_study: list[MentorReportStudyEntry] = Field(default_factory=list)
    previous_gaps: list[MentorReportGapEntry] = Field(default_factory=list)
    learner_gaps: list[str] = Field(
        default_factory=list,
        description="Diagnosis-level gaps not yet addressed",
    )
