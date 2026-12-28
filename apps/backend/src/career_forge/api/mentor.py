"""Mentor HTTP routes — the whole Roadmap (HAC-13, LABS01-251)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.schemas.assistant import Conversation
from career_forge.schemas.mentor import (
    DismissSuggestionRequest,
    MentorContextSnapshot,
    MentorRequest,
    MentorRunResponse,
)
from career_forge.services import assistant_flow
from career_forge.services import mentor as mentor_service
from career_forge.services.conversations import read_conversation
from career_forge.services.open_assessments import require_assistance
from career_forge.services.roadmap import learner_roadmap

router = APIRouter()


@router.get("/context", response_model=MentorContextSnapshot)
def get_mentor_context(
    external_id: EmailExternalId,
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> MentorContextSnapshot:
    """What the Mentor knows about this Roadmap, with the reviews it suggests."""
    on = learner_roadmap(db, external_id, roadmap_id)
    require_assistance(db, on)
    return mentor_service.load_mentor_context(db, on)


@router.get("/conversation", response_model=Conversation)
def get_mentor_conversation(
    external_id: EmailExternalId,
    roadmap_id: uuid.UUID | None = Query(None),
    db: Session = Depends(get_db),
) -> Conversation:
    return read_conversation(db, learner_roadmap(db, external_id, roadmap_id), "mentor")


@router.post("/suggestions/dismiss", status_code=204)
def dismiss_suggestion(
    body: DismissSuggestionRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> None:
    """Ignore one suggestion. The Roadmap does not change."""
    on = learner_roadmap(db, external_id, body.roadmap_id)
    require_assistance(db, on)
    mentor_service.dismiss_suggestion(db, on, body.key)


@router.post("", response_model=MentorRunResponse)
async def chat_with_mentor(
    body: MentorRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> MentorRunResponse:
    return await assistant_flow.ask_mentor(db, body.model_copy(update={"user_id": external_id}))
