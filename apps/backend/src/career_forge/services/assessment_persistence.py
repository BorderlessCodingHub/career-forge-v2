"""Record an official attempt and what it does to mastery (HAC-78, LABS01-251)."""

from __future__ import annotations

from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.user_skill_node import UserSkillNode
from career_forge.db.models.validation import Validation
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import NotFoundError
from career_forge.schemas.common import SkillStatus, ValidationStatus
from career_forge.schemas.validation import AssessmentInput, ValidationResponse
from career_forge.services.roadmap import (
    _ensure_user_row_for_catalog_node,
    ensure_state_rows,
    get_user_roadmap,
)
from career_forge.services.validation import AssessmentTarget


def record_official_attempt(
    session: Session,
    target: AssessmentTarget,
    attempt: AssessmentInput,
    result: ValidationResponse,
) -> None:
    """Store the attempt and move only the assessed Node.

    Approval is never withdrawn: a later attempt below the cutoff recommends a
    review and leaves the best grade. A locked Node that fails stays locked,
    because its prerequisites are still pending.
    """
    # Two attempts sent at once are recorded one after the other.
    user = get_by_external_id(session, attempt.user_id, lock=True)
    if user is None:
        raise NotFoundError("Learner not found")
    artifact = target.artifact
    row = ensure_state_rows(session, user, artifact).get(attempt.node_id)
    if row is None:
        row = _ensure_user_row_for_catalog_node(
            session, user, attempt.node_id, target.roadmap, artifact,
        )
    session.refresh(row)

    mastered = row.status == SkillStatus.APROVADO.value
    if result.status == ValidationStatus.APROVADO:
        row.status = SkillStatus.APROVADO.value
        row.mastery_score = max(row.mastery_score, result.score) if mastered else result.score
        row.review_recommended = False
    elif mastered:
        row.review_recommended = True
    else:
        row.mastery_score = result.score
        if target.node.status != SkillStatus.BLOQUEADO:
            row.status = SkillStatus.REVISAR.value

    session.add(
        Validation(
            user_id=user.id,
            skill_node_id=attempt.node_id,
            user_skill_node_id=row.id,
            artifact_id=artifact.id if artifact else None,
            modality=attempt.modality,
            score=result.score,
            passed=result.status == ValidationStatus.APROVADO,
            feedback=result.mentor_summary,
            outcome=result.model_dump(
                mode="json", include={"criteria", "strengths", "gaps", "next_action"},
            ),
            questions=[
                {"id": answer.question_id, "prompt": prompt, "rubric_criterion": criterion}
                for answer, prompt, criterion in zip(
                    attempt.answers, attempt.prompts, attempt.rubric, strict=True,
                )
            ],
            answers=[answer.model_dump() for answer in attempt.answers],
        ),
    )
    session.flush()
    _store_opened(session, attempt.user_id, artifact, ensure_state_rows(session, user, artifact))
    session.commit()


def _store_opened(
    session: Session,
    user_id: str,
    artifact: ForgeArtifact | None,
    rows: dict[str, UserSkillNode],
) -> None:
    """Write down what the approval opened. An older release reads only the rows."""
    for node in get_user_roadmap(session, user_id, artifact=artifact).nodes:
        row = rows.get(node.node_id)
        if row is not None and row.status == SkillStatus.BLOQUEADO.value:
            row.status = node.status.value
