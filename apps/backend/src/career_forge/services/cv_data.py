"""What was read in the résumé: she confirms it, reviews it and removes it (LABS01-251).

The file and its text are discarded once the interview starts. The signals wait
on the diagnosis session until she confirms, and then only the ones she kept
stay, on her profile.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from career_forge.db.models.diagnosis_session import DiagnosisSessionRecord
from career_forge.db.models.graph_run import GraphRunRecord
from career_forge.db.models.profile import Profile
from career_forge.schemas.diagnosis import DiagnosisResponse
from career_forge.schemas.diagnosis_interview import CvSignals
from career_forge.schemas.privacy import CvData
from career_forge.schemas.profile_diagnosis import PROFILE_DIAGNOSIS_VERSION
from career_forge.services.privacy import get_owner

_INTERVIEW = "diagnosis_interview"


def _forget_analysis(row: DiagnosisSessionRecord) -> None:
    """Drop the signals and the Judge's notes about them. The progress stays."""
    row.cv_signals = None
    dimensions = (row.belief_state or {}).get("dimensions") or {}
    row.belief_state = {
        **(row.belief_state or {}),
        "dimensions": {
            key: {**value, "evidence": [], "note": ""} for key, value in dimensions.items()
        },
    }


def _sessions(session: Session, external_id: str) -> list[DiagnosisSessionRecord]:
    return list(
        session.scalars(
            select(DiagnosisSessionRecord)
            .where(DiagnosisSessionRecord.user_id == external_id)
            .order_by(DiagnosisSessionRecord.updated_at.desc()),
        ),
    )


def _empty_interview_runs(session: Session, external_id: str) -> None:
    """Keep the run records for cost and audit, without what was said in them."""
    session.execute(
        update(GraphRunRecord)
        .where(GraphRunRecord.user_id == external_id, GraphRunRecord.graph_name == _INTERVIEW)
        .values(input={}, output=None, raw_events=[], normalized_events=[]),
    )


def keep_only_confirmed(
    session: Session, external_id: str, confirmed: DiagnosisResponse,
) -> None:
    """In the caller's transaction, forget the analysis she has just reviewed."""
    for row in _sessions(session, external_id):
        _forget_analysis(row)
        if row.diagnosis is not None:
            row.diagnosis = confirmed.model_dump(mode="json")
    _empty_interview_runs(session, external_id)


def _confirmed(profile: Profile | None) -> dict[str, Any] | None:
    envelope = profile.diagnosis if profile else None
    if not envelope or envelope.get("version") != PROFILE_DIAGNOSIS_VERSION:
        return None
    return (envelope.get("intake") or {}).get("cv_signals")


def _held(raw: dict[str, Any] | None) -> CvSignals | None:
    signals = CvSignals.model_validate(raw) if raw else None
    return signals if signals and any(signals.model_dump().values()) else None


def _profile(session: Session, external_id: str) -> Profile | None:
    owner = get_owner(session, external_id, lock=True)
    return session.scalar(select(Profile).where(Profile.user_id == owner.id))


def read_cv_data(session: Session, external_id: str) -> CvData:
    owner = get_owner(session, external_id)
    profile = session.scalar(select(Profile).where(Profile.user_id == owner.id))
    if signals := _held(_confirmed(profile)):
        return CvData(signals=signals, confirmed=True)
    waiting = (_held(row.cv_signals) for row in _sessions(session, external_id))
    return CvData(signals=next(filter(None, waiting), None), confirmed=False)


def _store(session: Session, profile: Profile, signals: CvSignals | None) -> None:
    envelope = profile.diagnosis or {}
    kept = signals.model_dump(mode="json") if signals else None
    profile.diagnosis = {**envelope, "intake": {**envelope["intake"], "cv_signals": kept}}


def keep_cv_data(session: Session, external_id: str, wanted: CvSignals) -> CvData:
    """Keep the part of the confirmed signals she still wants. Nothing can be added."""
    profile = _profile(session, external_id)
    held = _held(_confirmed(profile))
    if profile is not None and held is not None:
        kept = {
            name: [item for item in value if item in getattr(wanted, name)]
            if isinstance(value, list)
            else value if value == getattr(wanted, name) else None
            for name, value in held.model_dump().items()
        }
        _store(session, profile, _held(kept))
        session.commit()
    return read_cv_data(session, external_id)


def remove_cv_data(session: Session, external_id: str) -> None:
    """Everything read in the résumé, confirmed or still waiting for review."""
    profile = _profile(session, external_id)
    if profile is not None and _confirmed(profile) is not None:
        _store(session, profile, None)
    for row in _sessions(session, external_id):
        if row.cv_signals is not None:
            _forget_analysis(row)
    _empty_interview_runs(session, external_id)
    session.commit()
