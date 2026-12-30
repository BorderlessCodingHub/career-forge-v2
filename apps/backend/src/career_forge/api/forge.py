"""Forge HTTP routes — sync collect + SSE stream via GraphExecutor."""

from __future__ import annotations

from contextlib import aclosing
from typing import Any

import jwt
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from career_forge.ai.executor import get_graph_executor
from career_forge.ai.tracing import with_trace_input
from career_forge.ai.run import GraphRun, GraphRunResult, get_graph_run_store
from career_forge.ai.streaming.sse import format_sse, sse_connected_body, sse_response
from career_forge.api.deps import EmailExternalId
from career_forge.auth.stream_tickets import (
    decode_forge_stream_ticket,
    mint_forge_stream_ticket,
    stream_ticket_ttl_seconds,
)
from career_forge.db.repositories.user import get_by_external_id
from career_forge.db.session import get_db, off_loop
from career_forge.schemas.forge import (
    ForgeRunRequest,
    ForgeRunResponse,
    ForgeStreamTicketResponse,
)
from career_forge.services.entitlement import authorize_forge_start
from career_forge.services.provider_switch import stamp_run_provider
from career_forge.services.forge_locale import stamp_forge_output_locale
from career_forge.services.forge_persistence import extract_goal_id, persist_graph_ready
from career_forge.services.video_references import schedule_video_reference_pass
from career_forge.services.lean_forge import apply_lean_forge_input
from career_forge.services.profile_diagnosis import load_forge_motor_input

router = APIRouter()


def _build_forge_input(
    body: ForgeRunRequest,
    motor_input: dict[str, Any] | None,
) -> dict[str, Any]:
    if body.diagnosis is not None:
        merged = {"diagnosis": body.diagnosis.model_dump(mode="json")}
        if body.input.get("goal_id"):
            merged["goal_id"] = body.input["goal_id"]
    elif motor_input is not None:
        merged = dict(motor_input)
    else:
        raise HTTPException(
            status_code=422,
            detail="diagnosis is required when no confirmed profile exists for user_id",
        )
    merged.update(body.input)
    return apply_lean_forge_input(merged)


def _require_owned_run(run_id: str, external_id: str) -> GraphRun:
    store = get_graph_run_store()
    run = store.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"GraphRun {run_id} not found")
    if run.user_id != external_id:
        raise HTTPException(status_code=403, detail="Forge run belongs to another user")
    return run


def _validate_stream_ticket(run_id: str, ticket: str | None) -> GraphRun:
    if not ticket:
        raise HTTPException(status_code=401, detail="Missing or invalid stream ticket")
    try:
        claims = decode_forge_stream_ticket(ticket)
    except (jwt.PyJWTError, ValueError):
        raise HTTPException(status_code=401, detail="Missing or invalid stream ticket") from None
    if claims["run_id"] != run_id:
        raise HTTPException(status_code=401, detail="Missing or invalid stream ticket")
    store = get_graph_run_store()
    run = store.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"GraphRun {run_id} not found")
    if run.user_id != claims["sub"]:
        raise HTTPException(status_code=401, detail="Missing or invalid stream ticket")
    return run


@router.post("", response_model=ForgeRunResponse, status_code=202)
@router.post("/runs", response_model=ForgeRunResponse, status_code=202)
def forge_run(
    body: ForgeRunRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> ForgeRunResponse:
    """Enqueue roadmap forge run — client streams via GET /forge/{run_id}/stream.

    ``POST /forge/runs`` is preferred behind Next.js (App Router page occupies ``/forge``).
    ``POST /forge`` remains for direct API / tests.

    Identity comes from Bearer ``sub`` (ADR-003); body ``user_id`` is ignored.
    """
    motor_input: dict[str, Any] | None = None
    if body.diagnosis is None:
        motor_input = load_forge_motor_input(db, external_id)

    account = get_by_external_id(db, external_id)
    stored_locale = account.ui_locale if account is not None else None
    store = get_graph_run_store()
    run = with_trace_input(
        stamp_run_provider(
            GraphRun(
                graph_name="roadmap_forge",
                user_id=external_id,
                input=stamp_forge_output_locale(
                    _build_forge_input(body, motor_input),
                    stored_locale,
                ),
            ),
            db,
        )
    )
    authorize_forge_start(db, run)
    store.save(run)
    from career_forge.services.continuity import record_roadmap_presence

    record_roadmap_presence(db, external_id)

    return ForgeRunResponse(
        run_id=run.id,
        status=run.status,
        events=[],
        output=None,
    )


@router.post("/{run_id}/stream-ticket", response_model=ForgeStreamTicketResponse)
def forge_stream_ticket(
    run_id: str,
    external_id: EmailExternalId,
) -> ForgeStreamTicketResponse:
    """Mint a short-lived ticket for EventSource-compatible SSE (CAR-26)."""
    _require_owned_run(run_id, external_id)
    ticket = mint_forge_stream_ticket(external_id, run_id)
    return ForgeStreamTicketResponse(
        ticket=ticket,
        expires_in=stream_ticket_ttl_seconds(),
    )


@router.get("/{run_id}/stream")
async def forge_stream(
    run_id: str,
    ticket: str | None = Query(default=None),
) -> StreamingResponse:
    """Stream forge events for an existing run via GraphExecutor (SSE).

    Requires ``?ticket=`` from ``POST /forge/{run_id}/stream-ticket`` (CAR-26).
    Path remains Bearer-exempt so EventSource / query-ticket clients work.
    """
    run = await off_loop(_validate_stream_ticket, run_id, ticket)

    executor = get_graph_executor()
    event_iter = await executor.execute(run, stream=True)
    assert not isinstance(event_iter, GraphRunResult)

    async def sse_body():
        graph_ready_event: dict[str, Any] | None = None
        async with aclosing(event_iter) as events:
            async for event in events:
                if isinstance(event, dict) and event.get("type") == "graph_ready":
                    graph_ready_event = event
                yield format_sse(event)
        goal_id = extract_goal_id(run.input if isinstance(run.input, dict) else None)
        artifact = await off_loop(
            persist_graph_ready,
            run.user_id,
            graph_ready_event,
            graph_run_id=run.id,
            goal_id=goal_id,
        )
        if artifact is not None:
            schedule_video_reference_pass(run.user_id, run.id)

    return sse_response(sse_connected_body(sse_body()))
