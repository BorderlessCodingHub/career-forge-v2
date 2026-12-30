"""Adaptive diagnosis interview contracts — universal profile rubric (ADR-002)."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from career_forge.schemas.common import FreeText
from career_forge.schemas.diagnosis import DiagnosisResponse
from career_forge.output_locale import is_portuguese

# --- Universal profile dimensions (single source of truth) ---

RubricDimensionKey = Literal[
    "motivation_goal",
    "background_transfer",
    "learning_velocity",
    "hands_on_proof",
    "constraints",
]

PROFILE_DIMENSION_KEYS: tuple[RubricDimensionKey, ...] = (
    "motivation_goal",
    "background_transfer",
    "learning_velocity",
    "hands_on_proof",
    "constraints",
)

PROFILE_DIMENSION_LABELS: dict[RubricDimensionKey, str] = {
    "motivation_goal": "Goal",
    "background_transfer": "Where you come from",
    "learning_velocity": "Learning cadence",
    "hands_on_proof": "Hands-on proof",
    "constraints": "Real context",
}

PROFILE_DIMENSION_DESCRIPTIONS: dict[RubricDimensionKey, str] = {
    "motivation_goal": "Why this path and alignment with your goal",
    "background_transfer": "Prior domain and habits you bring into tech",
    "learning_velocity": "How much you practice, how often, and how consistently",
    "hands_on_proof": "Largest thing you have built, attempted, or shipped",
    "constraints": "Hours/week, language, budget, how you study today",
}

_PROFILE_DIMENSION_LABELS_PT: dict[RubricDimensionKey, str] = {
    "motivation_goal": "Objetivo",
    "background_transfer": "De onde você vem",
    "learning_velocity": "Ritmo de estudo",
    "hands_on_proof": "Prova prática",
    "constraints": "Contexto real",
}

_PROFILE_DIMENSION_DESCRIPTIONS_PT: dict[RubricDimensionKey, str] = {
    "motivation_goal": "Por que este caminho e o alinhamento com seu objetivo",
    "background_transfer": "Domínio anterior e hábitos que você traz para a tecnologia",
    "learning_velocity": "Quanto você pratica, com que frequência e com que constância",
    "hands_on_proof": "A maior coisa que você construiu, tentou ou publicou",
    "constraints": "Horas por semana, idioma, orçamento, como você estuda hoje",
}


def dimension_label(key: RubricDimensionKey, locale: str | None = None) -> str:
    """Sidebar name for one dimension. The rubric key stays English."""
    if is_portuguese(locale):
        return _PROFILE_DIMENSION_LABELS_PT[key]
    return PROFILE_DIMENSION_LABELS[key]


def dimension_description(key: RubricDimensionKey, locale: str | None = None) -> str:
    """Sidebar description for one dimension."""
    if is_portuguese(locale):
        return _PROFILE_DIMENSION_DESCRIPTIONS_PT[key]
    return PROFILE_DIMENSION_DESCRIPTIONS[key]

SATURATION_CONFIDENCE_THRESHOLD = 0.75
MAX_INTERVIEW_ROUNDS = 2
# Express may ask one essential question before the profile (ADR-016).
MAX_EXPRESS_ROUNDS = 1
MAX_QUESTIONS_PER_TURN = 2

DiagnosisSessionStatus = Literal["asking", "complete"]
RubricDimensionStatus = Literal["pending", "mapped", "needs_clarification"]
YearsXpRange = Literal["0-1", "1-3", "3-5", "5+"]
DiagnosisMode = Literal["express", "personalized"]
WeeklyHours = Annotated[int, Field(ge=1, le=60, description="Study hours she has in a week")]


class RubricDimension(BaseModel):
    """Judge belief for one profile dimension."""

    key: RubricDimensionKey
    label: str
    confidence: float = Field(ge=0.0, le=1.0)
    evidence: list[str] = Field(default_factory=list)
    status: RubricDimensionStatus = "pending"
    note: str = Field(
        default="",
        description="Succinct summary of what was inferred (intake, CV, or answers).",
    )


class BeliefState(BaseModel):
    """Per-dimension confidence + evidence maintained by the Judge."""

    dimensions: dict[RubricDimensionKey, RubricDimension]

    @classmethod
    def empty(cls) -> BeliefState:
        return cls(
            dimensions={
                key: RubricDimension(
                    key=key,
                    label=PROFILE_DIMENSION_LABELS[key],
                    confidence=0.0,
                    evidence=[],
                    status="pending",
                    note="",
                )
                for key in PROFILE_DIMENSION_KEYS
            },
        )

    def unsaturated_keys(self, threshold: float = SATURATION_CONFIDENCE_THRESHOLD) -> list[RubricDimensionKey]:
        return [key for key in PROFILE_DIMENSION_KEYS if self.dimensions[key].confidence < threshold]

    def interviewable_keys(self) -> list[RubricDimensionKey]:
        """Dimensions the Interviewer may still ask about."""
        return [
            key
            for key in PROFILE_DIMENSION_KEYS
            if self.dimensions[key].status in ("pending", "needs_clarification")
        ]

    def is_saturated(self, threshold: float = SATURATION_CONFIDENCE_THRESHOLD) -> bool:
        return all(dim.confidence >= threshold for dim in self.dimensions.values())

    def is_interview_complete(self, threshold: float = SATURATION_CONFIDENCE_THRESHOLD) -> bool:
        """True when every dimension is mapped with sufficient confidence."""
        return all(
            dim.status == "mapped" and dim.confidence >= threshold
            for dim in self.dimensions.values()
        )

    def profile_completeness(self, threshold: float = SATURATION_CONFIDENCE_THRESHOLD) -> float:
        if not self.dimensions:
            return 0.0
        mapped = sum(
            1
            for dim in self.dimensions.values()
            if dim.status == "mapped" and dim.confidence >= threshold
        )
        return mapped / len(PROFILE_DIMENSION_KEYS)

    def mean_confidence(self) -> float:
        """Mean confidence across the 5 live profile dims (soft-gate contract)."""
        if not PROFILE_DIMENSION_KEYS:
            return 0.0
        total = sum(self.dimensions[key].confidence for key in PROFILE_DIMENSION_KEYS)
        return total / len(PROFILE_DIMENSION_KEYS)


class CvAttachment(BaseModel):
    """PDF CV payload from Screen 1. Read once and never stored."""

    filename: str = Field(min_length=1)
    mime_type: Literal["application/pdf"]
    content_base64: str = Field(min_length=1)


class CvSignals(BaseModel):
    """Optional LLM-structured extract from CV text."""

    skills: list[str] = Field(default_factory=list)
    roles: list[str] = Field(default_factory=list)
    years_hint: str | None = None
    education: list[str] = Field(default_factory=list)
    evidence_snippets: list[str] = Field(default_factory=list)

    def is_empty(self) -> bool:
        return not any(self.model_dump().values())


class DiagnosisIntake(BaseModel):
    """Screen 1 payload — goal, motivation, optional CV."""

    user_id: str = Field(default="anonymous")
    goal_id: str = Field(description="Selected career goal slug")
    motivation: FreeText = Field(min_length=1, max_length=280)
    years_xp: YearsXpRange | None = None
    weekly_hours: WeeklyHours | None = None
    mode: DiagnosisMode = "personalized"
    cv: CvAttachment | None = None


class InterviewQuestion(BaseModel):
    """Interviewer output — one question (may cover multiple dimensions)."""

    id: str = Field(min_length=1)
    topic: str = Field(description="Sidebar label, e.g. Prova prática")
    rubric_key: RubricDimensionKey
    question: str = Field(min_length=1)
    example_of_answer: str = Field(min_length=1)


class InterviewAnswer(BaseModel):
    """User free-text answer for one question."""

    question_id: str = Field(min_length=1)
    text: FreeText = Field(min_length=1)

    @field_validator("text")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            msg = "answer text must be non-empty after stripping"
            raise ValueError(msg)
        return cleaned


class InterviewTurn(BaseModel):
    """Append-only transcript slice — questions asked and answers received."""

    questions: list[InterviewQuestion] = Field(max_length=MAX_QUESTIONS_PER_TURN)
    answers: list[InterviewAnswer] = Field(default_factory=list)


class RubricMapItem(BaseModel):
    """Sidebar mapping progress for one dimension."""

    rubric_key: RubricDimensionKey
    label: str
    description: str
    confidence: float = Field(ge=0.0, le=1.0)
    saturated: bool
    status: RubricDimensionStatus
    note: str = ""


def build_rubric_map(
    belief: BeliefState,
    *,
    threshold: float = SATURATION_CONFIDENCE_THRESHOLD,
    locale: str | None = None,
) -> list[RubricMapItem]:
    """Map belief state to frontend sidebar items (stable profile order).

    Label and description follow the locale of this response. The stored
    note is the text already generated for that dimension.
    """
    return [
        RubricMapItem(
            rubric_key=key,
            label=dimension_label(key, locale),
            description=dimension_description(key, locale),
            confidence=dim.confidence,
            saturated=dim.status == "mapped" and dim.confidence >= threshold,
            status=dim.status,
            note=dim.note,
        )
        for key in PROFILE_DIMENSION_KEYS
        for dim in (belief.dimensions[key],)
    ]


class DiagnosisSession(BaseModel):
    """Multi-turn diagnosis interview persisted between API turns.

    ``run_provider`` is the pin for this session's life. It is stored on the
    session row and kept off learner payloads.
    """

    session_id: str = Field(min_length=1)
    run_provider: Literal["direct", "gateway"] = Field(default="direct", exclude=True)
    intake: DiagnosisIntake
    belief: BeliefState = Field(default_factory=BeliefState.empty)
    cv_signals: CvSignals | None = None
    cv_removed: bool = Field(default=False, exclude=True)
    transcript: list[InterviewTurn] = Field(default_factory=list)
    status: DiagnosisSessionStatus = "asking"
    round_count: int = Field(default=0, ge=0, le=MAX_INTERVIEW_ROUNDS)
    diagnosis: DiagnosisResponse | None = None

    def is_complete(self) -> bool:
        return self.status == "complete"

    def should_finalize(self) -> bool:
        express = self.intake.mode == "express"
        return self.round_count >= (MAX_EXPRESS_ROUNDS if express else MAX_INTERVIEW_ROUNDS)


class InterviewStartRequest(DiagnosisIntake):
    """POST /diagnosis/interview/start body."""

    @model_validator(mode="after")
    def express_needs_hours(self) -> InterviewStartRequest:
        if self.mode == "express" and self.weekly_hours is None:
            msg = "express needs weekly_hours"
            raise ValueError(msg)
        return self


class InterviewTurnRequest(BaseModel):
    """POST /diagnosis/interview/{session_id}/turn body."""

    answers: list[InterviewAnswer] = Field(min_length=1, max_length=MAX_QUESTIONS_PER_TURN)


class InterviewTurnResponse(BaseModel):
    """Shared response shape for start + turn endpoints."""

    session_id: str
    mode: DiagnosisMode = "personalized"
    status: DiagnosisSessionStatus
    round_count: int = Field(default=0, ge=0, le=MAX_INTERVIEW_ROUNDS)
    questions: list[InterviewQuestion] = Field(default_factory=list, max_length=MAX_QUESTIONS_PER_TURN)
    mapping_progress: list[RubricMapItem] = Field(default_factory=list)
    diagnosis: DiagnosisResponse | None = None
    cv_signals: CvSignals | None = Field(
        default=None, description="What was read in the résumé, for her to review when it ends",
    )

    @field_validator("questions")
    @classmethod
    def validate_question_count(cls, value: list[InterviewQuestion]) -> list[InterviewQuestion]:
        if len(value) > MAX_QUESTIONS_PER_TURN:
            msg = f"at most {MAX_QUESTIONS_PER_TURN} questions per turn"
            raise ValueError(msg)
        return value

    @model_validator(mode="after")
    def validate_complete_has_diagnosis(self) -> InterviewTurnResponse:
        if self.status == "complete" and self.diagnosis is None:
            msg = "complete status requires diagnosis"
            raise ValueError(msg)
        if self.status == "asking" and self.diagnosis is not None:
            msg = "asking status must not include diagnosis"
            raise ValueError(msg)
        return self
