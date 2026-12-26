"""Read official attempts, each with the feedback it received (LABS01-251)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.user import User
from career_forge.db.models.user_skill_node import UserSkillNode
from career_forge.db.models.validation import Validation
from career_forge.services.roadmap import read_evidence


@dataclass(frozen=True)
class Attempt:
    id: uuid.UUID
    node_id: str
    modality: str | None
    score: int
    passed: bool
    criteria: list[dict[str, Any]]
    strengths: list[str]
    gaps: list[str]
    next_action: str
    summary: str
    created_at: datetime


def _legacy_outcomes(
    session: Session, user: User, attempts: list[Validation],
) -> dict[uuid.UUID, dict[str, Any]]:
    """Feedback of attempts from before each kept its own.

    Only the last one of a Node was stored, on the Node. An earlier attempt
    keeps its summary and gets no feedback that was not its own.
    """
    latest: dict[tuple[int | None, str], Validation] = {}
    for attempt in attempts:
        if attempt.outcome is None:
            key = (attempt.artifact_id, attempt.skill_node_id)
            if key not in latest or attempt.created_at > latest[key].created_at:
                latest[key] = attempt
    if not latest:
        return {}
    rows = session.scalars(select(UserSkillNode).where(UserSkillNode.user_id == user.id))
    return {
        latest[key].id: read_evidence(row.evidence).validation_summary()
        for row in rows
        if (key := (row.artifact_id, row.skill_node_id)) in latest
    }


def list_attempts(
    session: Session,
    user: User,
    artifact: ForgeArtifact | None,
    *,
    newest_first: bool = False,
    limit: int | None = None,
) -> list[Attempt]:
    """Attempts on one Roadmap. Without one, those that belong to none."""
    rows = list(
        session.scalars(
            select(Validation)
            .where(
                Validation.user_id == user.id,
                Validation.artifact_id == (artifact.id if artifact else None),
            )
            .order_by(Validation.created_at),
        ),
    )
    legacy = _legacy_outcomes(session, user, rows)
    if newest_first:
        rows.reverse()
    attempts: list[Attempt] = []
    for row in rows[:limit]:
        outcome = row.outcome or legacy.get(row.id) or {}
        attempts.append(
            Attempt(
                id=row.id,
                node_id=row.skill_node_id,
                modality=row.modality,
                score=row.score,
                passed=row.passed,
                criteria=list(outcome.get("criteria") or []),
                strengths=list(outcome.get("strengths") or []),
                gaps=list(outcome.get("gaps") or []),
                next_action=str(outcome.get("next_action") or "").strip(),
                summary=row.feedback or "",
                created_at=row.created_at,
            ),
        )
    return attempts
