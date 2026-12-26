"""Validation HTTP routes — HAC-10."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.schemas.validation import (
    Modality,
    ValidationQuestionsResponse,
    ValidationRequest,
    ValidationRunResponse,
)
from career_forge.services import assessment_flow
from career_forge.services import validation as validation_service
from career_forge.services.learner_locale import account_output_locale

router = APIRouter()


@router.get("/questions", response_model=ValidationQuestionsResponse)
def get_validation_questions(
    external_id: EmailExternalId,
    node_id: str = Query(..., min_length=1),
    modality: Modality = Query("interview"),
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> ValidationQuestionsResponse:
    """Questions of an official assessment, on the learner's own Roadmap."""
    try:
        return validation_service.build_validation_questions(
            node_id,
            db,
            locale=account_output_locale(external_id, db),
            modality=modality,
            target=validation_service.find_target(db, external_id, node_id, roadmap_id),
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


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

        record_roadmap_presence(db, external_id)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
