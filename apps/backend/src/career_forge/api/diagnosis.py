"""Diagnosis HTTP routes — sync collect via GraphExecutor."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from career_forge.ai.executor import get_graph_executor
from career_forge.ai.run import (
    GraphRun,
    GraphRunResult,
    get_graph_run_store,
    unwrap_graph_output,
)
from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db, off_loop_then_release
from career_forge.schemas.diagnosis import (
    DiagnosisRequest,
    DiagnosisResponse,
    DiagnosisRunResponse,
)
from career_forge.schemas.profile_diagnosis import (
    DiagnosisConfirmRequest,
    DiagnosisConfirmResponse,
)
from career_forge.services.entitlement import require_diagnosis_entitlement
from career_forge.services.profile_diagnosis import confirm_diagnosis
from career_forge.services.provider_switch import stamp_run_provider

router = APIRouter()


@router.post("", response_model=DiagnosisRunResponse)
async def create_diagnosis(
    body: DiagnosisRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> DiagnosisRunResponse:
    """Run onboarding diagnosis — collect full result (no SSE to client)."""

    def _open() -> GraphRun:
        require_diagnosis_entitlement(db, external_id)
        payload = body.model_copy(update={"user_id": external_id})
        run = stamp_run_provider(
            GraphRun(graph_name="diagnosis", user_id=external_id, input=payload.model_dump()), db,
        )
        get_graph_run_store().save(run)
        return run

    run = await off_loop_then_release(db, _open)
    executor = get_graph_executor()
    result = await executor.execute(run, stream=False)
    assert isinstance(result, GraphRunResult)

    diagnosis = unwrap_graph_output(result.run.output, DiagnosisResponse)

    return DiagnosisRunResponse(
        run_id=result.run.id,
        status=result.run.status,
        events=result.events,
        diagnosis=diagnosis,
    )


@router.post("/confirm", response_model=DiagnosisConfirmResponse)
def confirm_diagnosis_route(
    body: DiagnosisConfirmRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> DiagnosisConfirmResponse:
    """Persist confirmed diagnosis + intake context for forge motor."""
    return confirm_diagnosis(db, body.model_copy(update={"user_id": external_id}))
