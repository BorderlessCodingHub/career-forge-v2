"""Diagnosis interview session persistence + graph orchestration (HAC-44)."""

from __future__ import annotations

import os
from collections.abc import AsyncIterator
from contextlib import aclosing
from typing import Any, Protocol, runtime_checkable
from uuid import UUID, uuid4

from career_forge.ai.executor import GraphExecutor, get_graph_executor
from career_forge.ai.llm.diagnosis_interview import DiagnosisInterviewLlmError
from career_forge.ai.run import GraphRun, GraphRunResult, GraphRunStore, get_graph_run_store
from career_forge.ai.streaming.sse import events_to_sse
from career_forge.persistence.store_mode import resolve_persistence_backend
from career_forge.db.models.diagnosis_session import DiagnosisSessionRecord
from career_forge.db.models.provider_switch import RunProvider
from career_forge.db.session import SessionLocal, off_loop
from career_forge.schemas.cv import CvParseResult
from career_forge.schemas.diagnosis_interview import (
    MAX_QUESTIONS_PER_TURN,
    BeliefState,
    CvSignals,
    DiagnosisSession,
    InterviewStartRequest,
    InterviewTurnRequest,
    InterviewTurnResponse,
    RubricMapItem,
    InterviewQuestion,
    build_rubric_map,
)
from career_forge.services.cv import parse_cv_attachment
from career_forge.services.cv_data import forget_analysis
from career_forge.services.learner_locale import account_output_locale
from career_forge.services.provider_switch import read_provider_switch


class DiagnosisSessionNotFoundError(Exception):
    """Session id not found."""


class DiagnosisSessionCompleteError(Exception):
    """Cannot submit turn on completed session."""


class DiagnosisInterviewTurnError(Exception):
    """Validation error on turn submission."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


@runtime_checkable
class DiagnosisSessionStore(Protocol):
    def save(self, session: DiagnosisSession) -> DiagnosisSession:
        """Keep it, and return what was kept."""
        ...
    def get(self, session_id: str) -> DiagnosisSession | None: ...


class InMemoryDiagnosisSessionStore:
    """Dev/test session store."""

    def __init__(self) -> None:
        self._sessions: dict[str, DiagnosisSession] = {}

    def save(self, session: DiagnosisSession) -> DiagnosisSession:
        self._sessions[session.session_id] = session
        return session

    def get(self, session_id: str) -> DiagnosisSession | None:
        return self._sessions.get(session_id)


class PostgresDiagnosisSessionStore:
    """Postgres-backed session store."""

    def save(self, session: DiagnosisSession) -> DiagnosisSession:
        db = SessionLocal()
        try:
            record_id = UUID(session.session_id)
            existing = db.get(DiagnosisSessionRecord, record_id, with_for_update=True)
            payload = _session_to_record_fields(session)
            if existing is None:
                db.add(
                    DiagnosisSessionRecord(
                        id=record_id,
                        user_id=session.intake.user_id,
                        **payload,
                    ),
                )
                db.commit()
                return session
            removed_meanwhile = existing.cv_removed and not session.cv_removed
            for key, value in payload.items():
                setattr(existing, key, value)
            if removed_meanwhile:
                # The question being written still came from the résumé.
                forget_analysis(existing)
            kept = _record_to_session(existing)
            db.commit()
            return kept
        finally:
            db.close()

    def get(self, session_id: str) -> DiagnosisSession | None:
        db = SessionLocal()
        try:
            record = db.get(DiagnosisSessionRecord, UUID(session_id))
            if record is None:
                return None
            return _record_to_session(record)
        finally:
            db.close()


def _session_to_record_fields(session: DiagnosisSession) -> dict:
    return {
        "status": session.status,
        "intake": session.intake.model_dump(),
        "belief_state": session.belief.model_dump(),
        "cv_signals": session.cv_signals.model_dump() if session.cv_signals else None,
        "transcript": [turn.model_dump() for turn in session.transcript],
        "round_count": session.round_count,
        "diagnosis": session.diagnosis.model_dump() if session.diagnosis else None,
        "run_provider": session.run_provider,
    }


def _record_to_session(record: DiagnosisSessionRecord) -> DiagnosisSession:
    return DiagnosisSession(
        session_id=str(record.id),
        intake=record.intake,
        belief=BeliefState.model_validate(record.belief_state),
        cv_signals=record.cv_signals,
        transcript=record.transcript,
        status=record.status,
        round_count=record.round_count,
        diagnosis=record.diagnosis,
        cv_removed=record.cv_removed,
        run_provider=record.run_provider,  # type: ignore[arg-type]
    )


_default_store: DiagnosisSessionStore | None = None


def get_diagnosis_session_store() -> DiagnosisSessionStore:
    global _default_store
    if _default_store is not None:
        return _default_store

    backend = resolve_persistence_backend(
        os.getenv("DIAGNOSIS_SESSION_STORE"),
        env_var="DIAGNOSIS_SESSION_STORE",
    )
    if backend == "postgres":
        _default_store = PostgresDiagnosisSessionStore()
    else:
        _default_store = InMemoryDiagnosisSessionStore()
    return _default_store


def set_diagnosis_session_store(store: DiagnosisSessionStore | None) -> None:
    global _default_store
    _default_store = store


def _extract_graph_output(result: GraphRunResult) -> dict:
    output = result.run.output
    if output is None:
        msg = "diagnosis_interview graph completed without output"
        raise DiagnosisInterviewLlmError(msg)

    if output.get("type") == "graph_complete" and isinstance(output.get("output"), dict):
        return output["output"]

    if isinstance(output, dict) and "session" in output:
        return output

    msg = "unexpected graph output shape"
    raise DiagnosisInterviewLlmError(msg)


def _run_provider_at_start() -> RunProvider:
    """Read the Provider switch once, when a diagnosis session begins."""
    db = SessionLocal()
    try:
        return read_provider_switch(db).run_provider
    finally:
        db.close()


def _new_session(
    body: InterviewStartRequest,
) -> tuple[DiagnosisSession, CvParseResult | None]:
    """Read the résumé now. The file and its text go no further than this turn."""
    cv = parse_cv_attachment(body.cv) if body.cv else None
    session = DiagnosisSession(
        session_id=str(uuid4()),
        intake=body.model_copy(update={"cv": None}, deep=True),
        cv_signals=cv.signals if cv else None,
        run_provider=_run_provider_at_start(),
    )
    return session, cv


def _keep_held(session: DiagnosisSession, updated: DiagnosisSession) -> DiagnosisSession:
    """The session row holds the pin and what it knows of the résumé. The graph never returns them."""
    return updated.model_copy(
        update={
            "run_provider": session.run_provider,
            "cv_signals": session.cv_signals,
            "cv_removed": session.cv_removed,
        },
    )


def _graph_input(
    *,
    phase: str,
    session: DiagnosisSession,
    answers: list | None,
) -> dict:
    """Re-read the account on this call. A client-supplied locale is not accepted."""
    return {
        "phase": phase,
        "session": session.model_dump(exclude={"cv_signals"}),
        "answers": [answer.model_dump() for answer in answers or []],
        "output_locale": account_output_locale(session.intake.user_id),
    }


def _graph_run(
    *,
    phase: str,
    session: DiagnosisSession,
    answers: list | None,
    cv: CvParseResult | None = None,
) -> GraphRun:
    """One GraphRun for this turn. Its provider is a copy of the session pin.

    The session row is the pin. This copy only binds model chat for the turn.
    With a résumé, every turn is private: the Judge's notes may quote it.
    """
    graph_input = _graph_input(phase=phase, session=session, answers=answers)
    had_cv = cv is not None or session.cv_signals is not None
    return GraphRun(
        graph_name="diagnosis_interview",
        user_id=session.intake.user_id,
        input={"phase": phase} if had_cv else graph_input,
        private=had_cv,
        private_input={**graph_input, "cv": cv.model_dump() if cv else None} if had_cv else {},
        run_provider=session.run_provider,
    )


def _session_to_turn_response(session: DiagnosisSession) -> InterviewTurnResponse:
    questions: list[InterviewQuestion] = []
    if session.status == "asking" and session.transcript:
        open_turn = session.transcript[-1]
        if not open_turn.answers:
            questions = open_turn.questions[:MAX_QUESTIONS_PER_TURN]

    return InterviewTurnResponse(
        session_id=session.session_id,
        mode=session.intake.mode,
        status=session.status,
        round_count=session.round_count,
        questions=questions,
        mapping_progress=build_rubric_map(
            session.belief,
            locale=account_output_locale(session.intake.user_id),
        ),
        diagnosis=session.diagnosis,
        cv_signals=_signals_to_review(session),
    )


def _signals_to_review(session: DiagnosisSession) -> CvSignals | None:
    signals = session.cv_signals
    if signals is None or signals.is_empty() or not session.is_complete():
        return None
    return signals


def _graph_output_to_response(
    graph_output: dict, session: DiagnosisSession,
) -> InterviewTurnResponse:
    if session.cv_removed:
        return _session_to_turn_response(session)
    return InterviewTurnResponse(
        session_id=graph_output["session_id"],
        mode=session.intake.mode,
        status=graph_output["status"],
        round_count=session.round_count,
        questions=graph_output.get("questions") or [],
        mapping_progress=graph_output.get("mapping_progress") or [],
        diagnosis=graph_output.get("diagnosis"),
        cv_signals=_signals_to_review(session),
    )


class DiagnosisSessionService:
    """Orchestrates interview sessions via GraphExecutor."""

    def __init__(
        self,
        *,
        session_store: DiagnosisSessionStore | None = None,
        graph_store: GraphRunStore | None = None,
        executor: GraphExecutor | None = None,
    ) -> None:
        self._graph_store = graph_store or get_graph_run_store()
        self._sessions = session_store or get_diagnosis_session_store()
        self._executor = executor or GraphExecutor(store=self._graph_store)

    def _open(self, body: InterviewStartRequest) -> tuple[DiagnosisSession, CvParseResult | None]:
        session, cv = _new_session(body)
        self._sessions.save(session)
        return session, cv

    def _new_run(self, **turn: Any) -> GraphRun:
        run = _graph_run(**turn)
        self._graph_store.save(run)
        return run

    def _keep_turn(self, session: DiagnosisSession, graph_output: dict) -> InterviewTurnResponse:
        updated = _keep_held(session, DiagnosisSession.model_validate(graph_output["session"]))
        return _graph_output_to_response(graph_output, self._sessions.save(updated))

    async def start_interview(self, body: InterviewStartRequest) -> InterviewTurnResponse:
        session, cv = await off_loop(self._open, body)

        graph_output = await self._execute_graph(
            phase="start",
            session=session,
            answers=None,
            cv=cv,
        )
        return await off_loop(self._keep_turn, session, graph_output)

    async def stream_interview_start(
        self,
        body: InterviewStartRequest,
    ) -> AsyncIterator[str]:
        session, cv = await off_loop(self._open, body)

        async for line in self._stream_graph(
            phase="start",
            session=session,
            answers=None,
            cv=cv,
        ):
            yield line

    async def stream_interview_turn(
        self,
        session_id: str,
        user_id: str,
        body: InterviewTurnRequest,
    ) -> AsyncIterator[str]:
        session = await off_loop(self._mine, session_id, user_id)
        if session.is_complete():
            raise DiagnosisSessionCompleteError(session_id)

        self._validate_turn(session, body)

        async for line in self._stream_graph(
            phase="turn",
            session=session,
            answers=body.answers,
        ):
            yield line

    async def _stream_graph(
        self,
        *,
        phase: str,
        session: DiagnosisSession,
        answers: list | None,
        cv: CvParseResult | None = None,
    ) -> AsyncIterator[str]:
        run = await off_loop(self._new_run, phase=phase, session=session, answers=answers, cv=cv)
        event_iter = await self._executor.execute(run, stream=True)
        assert not isinstance(event_iter, GraphRunResult)

        async def _events() -> AsyncIterator[dict]:
            async with aclosing(event_iter) as events:
                async for event in events:
                    if event.get("type") == "graph_complete":
                        graph_output = event.get("output") or {}
                        if isinstance(graph_output, dict) and "session" in graph_output:
                            # A copy, because the run records the event itself.
                            # Serialize only the public response, never graph state or stale notes.
                            shown = await off_loop(self._keep_turn, session, graph_output)
                            event = {**event, "output": shown.model_dump(mode="json")}
                    yield event

        async for line in events_to_sse(_events()):
            yield line

    def _mine(self, session_id: str, user_id: str) -> DiagnosisSession:
        session = self._sessions.get(session_id)
        if session is None or session.intake.user_id != user_id:
            raise DiagnosisSessionNotFoundError(session_id)
        return session

    def get_session(self, session_id: str, user_id: str) -> InterviewTurnResponse:
        session = self._mine(session_id, user_id)
        return _session_to_turn_response(session)

    async def submit_turn(
        self,
        session_id: str,
        user_id: str,
        body: InterviewTurnRequest,
    ) -> InterviewTurnResponse:
        session = await off_loop(self._mine, session_id, user_id)
        if session.is_complete():
            raise DiagnosisSessionCompleteError(session_id)

        self._validate_turn(session, body)

        graph_output = await self._execute_graph(
            phase="turn",
            session=session,
            answers=body.answers,
        )
        return await off_loop(self._keep_turn, session, graph_output)

    def _validate_turn(
        self,
        session: DiagnosisSession,
        body: InterviewTurnRequest,
    ) -> None:
        if not session.transcript:
            raise DiagnosisInterviewTurnError("No open questions in this session.")

        open_turn = session.transcript[-1]
        expected_ids = {question.id for question in open_turn.questions}
        submitted_ids = {answer.question_id for answer in body.answers}

        if not submitted_ids.issubset(expected_ids):
            raise DiagnosisInterviewTurnError(
                "Answers do not match the current round questions.",
            )

        if len(body.answers) > MAX_QUESTIONS_PER_TURN:
            raise DiagnosisInterviewTurnError(
                f"Maximum of {MAX_QUESTIONS_PER_TURN} answers per round.",
            )

        if len(body.answers) < len(open_turn.questions):
            raise DiagnosisInterviewTurnError(
                "Responda todas as perguntas desta rodada.",
            )

    async def _execute_graph(
        self,
        *,
        phase: str,
        session: DiagnosisSession,
        answers: list | None,
        cv: CvParseResult | None = None,
    ) -> dict:
        run = await off_loop(self._new_run, phase=phase, session=session, answers=answers, cv=cv)
        try:
            result = await self._executor.execute(run, stream=False)
        except DiagnosisInterviewLlmError:
            raise
        assert isinstance(result, GraphRunResult)
        if result.run.status == "failed":
            raise DiagnosisInterviewLlmError()
        return _extract_graph_output(result)


_default_service: DiagnosisSessionService | None = None


def get_diagnosis_session_service() -> DiagnosisSessionService:
    global _default_service
    if _default_service is None:
        _default_service = DiagnosisSessionService()
    return _default_service


def set_diagnosis_session_service(service: DiagnosisSessionService | None) -> None:
    global _default_service
    _default_service = service
