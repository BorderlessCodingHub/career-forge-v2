"""Mastery validation interview contracts (HAC-10)."""

from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from career_forge.schemas.common import FreeText, ValidationStatus
from career_forge.schemas.planning import PlanUpdateResponse
from career_forge.schemas.roadmap import RoadmapResponse


Modality = Literal["interview", "challenge"]

# Shown to the learner before the attempt.
PASS_THRESHOLD = 70


class ValidationQuestion(BaseModel):
    """Single interview question derived from node rubric."""

    id: str
    index: int = Field(ge=1, le=3)
    label: str = Field(description="Short tag, e.g. concept + application")
    prompt: str
    hint: str | None = None
    rubric_criterion: str


class AssessmentQuestions(BaseModel):
    """The three questions of an official assessment."""

    node_id: str
    node_title: str
    node_icon: str = "code"
    roadmap_id: uuid.UUID | None = None
    modality: Modality = "interview"
    brief: str | None = Field(default=None, description="What to build in a challenge")
    pass_threshold: int = PASS_THRESHOLD
    questions: list[ValidationQuestion] = Field(min_length=3, max_length=3)


class ValidationQuestionsResponse(AssessmentQuestions):
    attempt_id: uuid.UUID = Field(description="Hand it in with the answers")


class ValidationAnswer(BaseModel):
    """Learner answer tied to a generated question."""

    question_id: str
    answer: FreeText = Field(min_length=1)

    @field_validator("answer")
    @classmethod
    def strip_answer(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            msg = "answer cannot be empty"
            raise ValueError(msg)
        return stripped


class ValidationRequest(BaseModel):
    """Submit mastery interview answers for evaluation."""

    user_id: str = "demo-ana"
    node_id: str
    node_title: str
    attempt_id: uuid.UUID | None = Field(
        default=None, description="From the questions. Refused once that attempt has ended",
    )
    roadmap_id: uuid.UUID | None = Field(
        default=None, description="Roadmap where the attempt started; the active one when omitted",
    )
    modality: Modality = "interview"
    rubric: list[str] = Field(
        default_factory=list, description="Ignored: the server sets the criteria",
    )
    answers: list[ValidationAnswer] = Field(min_length=3, max_length=3)


class AssessmentInput(ValidationRequest):
    """What the graph grades. The server fills every field but the answers."""

    prompts: list[str] = Field(default_factory=list)
    brief: str | None = None
    locale: str | None = None


class CriterionDraft(BaseModel):
    score: int = Field(ge=0, le=100)
    feedback: str = ""


class EvaluationDraft(BaseModel):
    """One graded attempt before the server applies the cutoff."""

    criteria: list[CriterionDraft]
    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    next_action: str


class CriterionScore(CriterionDraft):
    """Every criterion weighs the same. The grade is their average, rounded down."""

    criterion: str


class ValidationResponse(BaseModel):
    """Structured result after an attempt."""

    score: int = Field(ge=0, le=100)
    status: ValidationStatus
    criteria: list[CriterionScore] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    next_action: str = Field(
        description="Actionable next step for the learner",
    )
    mentor_summary: str = Field(
        description="Collapsed accordion copy for Borderless mentors",
    )


class ValidationRunResponse(BaseModel):
    """GraphExecutor collect result + persisted validation."""

    run_id: str
    status: str
    events: list[dict]
    validation: ValidationResponse
    node_id: str
    node_status: str
    mastery_score: int
    review_recommended: bool = False
    roadmap_id: uuid.UUID | None = None
    plan_update: PlanUpdateResponse | None = None
    roadmap: RoadmapResponse | None = None
