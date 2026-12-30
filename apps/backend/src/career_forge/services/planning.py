"""What to study next after an official attempt (HAC-11, LABS01-251)."""

from __future__ import annotations

from career_forge.schemas.common import ValidationStatus
from career_forge.schemas.planning import PlanUpdateResponse, TodayFocus
from career_forge.schemas.validation import ValidationResponse


def build_plan_update(
    node_id: str,
    node_title: str,
    validation: ValidationResponse,
) -> PlanUpdateResponse:
    """Mission banner payload after an attempt."""
    failed = validation.status == ValidationStatus.REVISAR
    objective = validation.next_action
    if failed and validation.gaps:
        objective = f"{validation.gaps[0]} — {validation.next_action}"
    return PlanUpdateResponse(
        today_focus=TodayFocus(
            node_id=node_id,
            title=node_title,
            duration_minutes=45 if failed else 30,
            objective=objective,
        ),
        next_mission=f"{node_title} — {objective[:72].rstrip()}…"
        if len(objective) > 72
        else f"{node_title} — {objective}",
    )
