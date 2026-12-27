"""Tutor HTTP routes — one Node of one Roadmap (HAC-71, LABS01-251)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.schemas.assistant import Conversation
from career_forge.schemas.tutor import TutorContext, TutorRequest, TutorRunResponse
from career_forge.services import assistant_flow
from career_forge.services import tutor as tutor_service
from career_forge.services.conversations import read_conversation
from career_forge.services.validation import find_target

router = APIRouter()


@router.get("/context", response_model=TutorContext)
def get_tutor_context(
    external_id: EmailExternalId,
    node_id: str = Query(..., min_length=1),
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> TutorContext:
    """Concepts, References and open gaps that ground the Tutor on this Node."""
    target = find_target(db, external_id, node_id, roadmap_id)
    return tutor_service.load_tutor_context(db, external_id, target)


@router.get("/conversation", response_model=Conversation)
def get_tutor_conversation(
    external_id: EmailExternalId,
    node_id: str = Query(..., min_length=1),
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> Conversation:
    target = find_target(db, external_id, node_id, roadmap_id)
    return read_conversation(db, target.on, "tutor", node_id)


@router.post("", response_model=TutorRunResponse)
async def chat_with_tutor(
    body: TutorRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> TutorRunResponse:
    return await assistant_flow.ask_tutor(db, body.model_copy(update={"user_id": external_id}))
