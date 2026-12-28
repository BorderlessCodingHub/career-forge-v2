"""Validation HTTP routes — HAC-10."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db, off_loop
from career_forge.schemas.validation import (
    Modality,
    ValidationQuestionsResponse,
    ValidationRequest,
    ValidationRunResponse,
)
from career_forge.services import assessment_flow
from career_forge.services.open_assessments import leave_assessment
from career_forge.services.roadmap import learner_node

router = APIRouter()


@router.get("/questions", response_model=ValidationQuestionsResponse)
def get_validation_questions(
    external_id: EmailExternalId,
    response: Response,
    node_id: str = Query(..., min_length=1),
    modality: Modality = Query("interview"),
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> ValidationQuestionsResponse:
    """Questions of an official assessment. Handing them out opens the attempt."""
    try:
        questions = assessment_flow.start_validation(
            db, external_id, node_id, modality, roadmap_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    response.headers["Cache-Control"] = "no-store"
    return questions


@router.delete("/attempt", status_code=204)
def leave_attempt(
    external_id: EmailExternalId,
    node_id: str = Query(..., min_length=1),
    modality: Modality = Query("interview"),
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> None:
    """Leave without handing in. Nothing is recorded, and the assistants come back."""
    leave_assessment(db, learner_node(db, external_id, node_id, roadmap_id), modality)


@router.post("", response_model=ValidationRunResponse)
async def run_validation(
    body: ValidationRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> ValidationRunResponse:
    """Grade and record an official attempt — orchestrated by assessment_flow."""
    try:
        result = await assessment_flow.run_validation(
            db,
            body.model_copy(update={"user_id": external_id}),
        )
        from career_forge.services.continuity import record_roadmap_presence

        await off_loop(record_roadmap_presence, db, external_id)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
