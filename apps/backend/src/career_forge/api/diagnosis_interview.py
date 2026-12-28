"""Multi-turn diagnosis interview HTTP routes (HAC-44)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from career_forge.ai.llm.diagnosis_interview import DiagnosisInterviewLlmError
from career_forge.ai.streaming.sse import format_sse, sse_connected_body, sse_response
from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db, off_loop_then_release
from career_forge.schemas.diagnosis_interview import (
    InterviewStartRequest,
    InterviewTurnRequest,
    InterviewTurnResponse,
)
from career_forge.services.diagnosis_session import (
    DiagnosisInterviewTurnError,
    DiagnosisSessionCompleteError,
    DiagnosisSessionNotFoundError,
    get_diagnosis_session_service,
)
from career_forge.services.entitlement import require_diagnosis_entitlement

router = APIRouter()


@router.post("/interview/start", response_model=InterviewTurnResponse)
async def start_diagnosis_interview(
    body: InterviewStartRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> InterviewTurnResponse:
    """Start adaptive diagnosis interview — intake + optional CV → first questions."""
    await off_loop_then_release(db, require_diagnosis_entitlement, db, external_id)
    service = get_diagnosis_session_service()
    payload = body.model_copy(update={"user_id": external_id})
    try:
        return await service.start_interview(payload)
    except DiagnosisInterviewLlmError as exc:
        raise HTTPException(
            status_code=503,
            detail={"message": exc.retry_message, "retry": True},
        ) from exc


@router.post("/interview/start/stream")
async def start_diagnosis_interview_stream(
    body: InterviewStartRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """SSE stream — live mapping progress while starting the interview."""
    await off_loop_then_release(db, require_diagnosis_entitlement, db, external_id)
    service = get_diagnosis_session_service()
    payload = body.model_copy(update={"user_id": external_id})

    async def sse_body():
        try:
            async for line in service.stream_interview_start(payload):
                yield line
        except DiagnosisInterviewLlmError as exc:
            yield format_sse({"type": "error", "message": exc.retry_message})

    return sse_response(sse_connected_body(sse_body()))


@router.get("/interview/{session_id}", response_model=InterviewTurnResponse)
def get_diagnosis_session(
    session_id: str,
    external_id: EmailExternalId,
) -> InterviewTurnResponse:
    """Resume an in-progress or completed diagnosis interview session."""
    service = get_diagnosis_session_service()
    try:
        return service.get_session(session_id, external_id)
    except DiagnosisSessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Session not found.") from exc


@router.post("/interview/{session_id}/turn", response_model=InterviewTurnResponse)
async def submit_diagnosis_turn(
    session_id: str,
    body: InterviewTurnRequest,
    external_id: EmailExternalId,
) -> InterviewTurnResponse:
    """Submit answers for current round → next questions or final diagnosis."""
    service = get_diagnosis_session_service()
    try:
        return await service.submit_turn(session_id, external_id, body)
    except DiagnosisSessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Session not found.") from exc
    except DiagnosisSessionCompleteError as exc:
        raise HTTPException(status_code=409, detail="Session already completed.") from exc
    except DiagnosisInterviewTurnError as exc:
        raise HTTPException(status_code=422, detail=exc.message) from exc
    except DiagnosisInterviewLlmError as exc:
        raise HTTPException(
            status_code=503,
            detail={"message": exc.retry_message, "retry": True},
        ) from exc


@router.post("/interview/{session_id}/turn/stream")
async def submit_diagnosis_turn_stream(
    session_id: str,
    body: InterviewTurnRequest,
    external_id: EmailExternalId,
) -> StreamingResponse:
    """SSE stream — live mapping progress while processing a turn."""
    service = get_diagnosis_session_service()

    async def sse_body():
        try:
            async for line in service.stream_interview_turn(session_id, external_id, body):
                yield line
        except DiagnosisSessionNotFoundError:
            yield format_sse({"type": "error", "message": "Session not found."})
        except DiagnosisSessionCompleteError:
            yield format_sse({"type": "error", "message": "Session already completed."})
        except DiagnosisInterviewTurnError as exc:
            yield format_sse({"type": "error", "message": exc.message})
        except DiagnosisInterviewLlmError as exc:
            yield format_sse({"type": "error", "message": exc.retry_message})

    return sse_response(sse_connected_body(sse_body()))
