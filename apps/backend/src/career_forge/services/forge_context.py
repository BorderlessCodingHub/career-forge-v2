"""Build canonical learner context for Roadmap Forge planning."""

from __future__ import annotations

from pydantic import BaseModel, Field

from career_forge.schemas.diagnosis import DiagnosisResponse
from career_forge.schemas.profile_diagnosis import (
    DiagnosisMotorIntake,
    ProfileDiagnosisRecord,
    parse_profile_diagnosis,
)
from career_forge.services.forge_locale import forge_output_locale


class LearnerForgeContext(BaseModel):
    """Single payload consumed by roadmap planner/research/evaluator."""

    user_id: str
    goal_id: str
    motivation: str
    years_xp: str | None = None
    weekly_hours: int | None = None
    diagnosis: DiagnosisResponse
    interview_answers: dict[str, str] = Field(default_factory=dict)
    must_have_node_ids: list[str] = Field(default_factory=list)
    output_locale: str = "en"

    def compact_summary(self) -> str:
        answers = "; ".join(
            f"{key}: {value}" for key, value in self.interview_answers.items() if value
        )
        must = ", ".join(self.must_have_node_ids)
        return "\n".join(
            part
            for part in [
                f"goal_id: {self.goal_id}",
                f"motivation: {self.motivation}",
                f"years_xp: {self.years_xp or 'not provided'}",
                f"weekly_hours: {self.weekly_hours}" if self.weekly_hours else "",
                f"profile: {self.diagnosis.profile.label}",
                f"strengths: {'; '.join(self.diagnosis.strengths)}",
                f"gaps: {'; '.join(self.diagnosis.gaps)}",
                f"priorities: {'; '.join(self.diagnosis.starting_priorities)}",
                f"must_have_node_ids: {must}" if must else "",
                f"interview_answers: {answers}" if answers else "",
            ]
            if part
        )


def build_forge_context_from_input(
    *,
    user_id: str,
    input_data: dict,
) -> LearnerForgeContext:
    """Build context from GraphRun input, supporting v2 profile envelopes."""
    diagnosis = DiagnosisResponse.model_validate(input_data.get("diagnosis") or input_data)
    profile_record = _profile_record_from_input(input_data, diagnosis)
    intake = profile_record.intake
    raw_must = input_data.get("must_have_node_ids") or []
    must_ids = [
        str(node_id)
        for node_id in raw_must
        if isinstance(node_id, str) and node_id.strip()
    ]
    raw_locale = input_data.get("output_locale")
    return LearnerForgeContext(
        user_id=user_id,
        goal_id=str(input_data.get("goal_id") or intake.goal_id),
        motivation=str(input_data.get("motivation") or intake.motivation),
        years_xp=str(input_data.get("years_xp") or intake.years_xp or "") or None,
        weekly_hours=input_data.get("weekly_hours") or intake.weekly_hours,
        diagnosis=profile_record.diagnosis,
        interview_answers=_answers_from_input(input_data, intake),
        must_have_node_ids=must_ids,
        output_locale=forge_output_locale(raw_locale if isinstance(raw_locale, str) else None),
    )


def _profile_record_from_input(
    input_data: dict,
    diagnosis: DiagnosisResponse,
) -> ProfileDiagnosisRecord:
    raw_profile = input_data.get("profile_diagnosis")
    if isinstance(raw_profile, dict):
        parsed = parse_profile_diagnosis(raw_profile)
        if parsed is not None:
            return parsed
    return ProfileDiagnosisRecord(
        diagnosis=diagnosis,
        intake=DiagnosisMotorIntake(
            goal_id=str(input_data.get("goal_id") or diagnosis.profile.track_id),
            motivation=str(input_data.get("motivation") or ""),
            years_xp=input_data.get("years_xp"),
            weekly_hours=input_data.get("weekly_hours"),
            answers=dict(input_data.get("answers") or {}),
        ),
    )


def _answers_from_input(
    input_data: dict,
    intake: DiagnosisMotorIntake,
) -> dict[str, str]:
    answers = dict(intake.answers)
    answers.update(
        {
            str(key): str(value)
            for key, value in dict(input_data.get("answers") or {}).items()
            if value
        },
    )
    return answers
