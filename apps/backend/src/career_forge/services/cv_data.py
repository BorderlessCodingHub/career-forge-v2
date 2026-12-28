"""What was read in the résumé: she confirms it, reviews it and removes it (LABS01-251).

The file and its text are discarded once the interview starts. The signals wait
on the diagnosis session until she confirms, and then only the ones she kept
stay, on her profile.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from career_forge.db.models.diagnosis_session import DiagnosisSessionRecord
from career_forge.db.models.profile import Profile
from career_forge.schemas.diagnosis import DiagnosisResponse
from career_forge.schemas.diagnosis_interview import PROFILE_DIMENSION_LABELS, CvSignals
from career_forge.schemas.privacy import CvData
from career_forge.schemas.profile_diagnosis import PROFILE_DIAGNOSIS_VERSION
from career_forge.services.privacy import get_owner


def forget_analysis(row: DiagnosisSessionRecord) -> None:
    """Drop the signals, the Judge's notes and the questions written from them.

    Her answers and the progress stay. Each question keeps only what it was about.

    Empty signals, not null: the session still knows it had a résumé, so it
    stays private. ``cv_removed`` stops a turn being written from bringing the
    signals back, and leaves the questions written after it alone.
    """
    row.cv_removed = True
    row.cv_signals = CvSignals().model_dump()
    belief = row.belief_state or {}
    row.belief_state = {
        **belief,
        "dimensions": {
            key: {**value, "evidence": [], "note": ""}
            for key, value in (belief.get("dimensions") or {}).items()
        },
    }
    row.transcript = [
        {**turn, "questions": [_without_wording(item) for item in turn.get("questions") or []]}
        for turn in row.transcript or []
    ]


def _without_wording(question: dict[str, Any]) -> dict[str, Any]:
    about = PROFILE_DIMENSION_LABELS[question["rubric_key"]]
    return {**question, "topic": about, "question": about, "example_of_answer": about}


def _sessions(
    session: Session, external_id: str, *, lock: bool = False,
) -> list[DiagnosisSessionRecord]:
    """The ones with a résumé, newest first."""
    query = (
        select(DiagnosisSessionRecord)
        .where(
            DiagnosisSessionRecord.user_id == external_id,
            func.jsonb_typeof(DiagnosisSessionRecord.cv_signals) == "object",
        )
        .order_by(DiagnosisSessionRecord.updated_at.desc())
    )
    return list(session.scalars(query.with_for_update() if lock else query))


def keep_only_confirmed(
    session: Session, external_id: str, confirmed: DiagnosisResponse,
) -> None:
    """In the caller's transaction, forget the finished interviews.

    She has just reviewed the newest one. An interview still open goes on.
    """
    finished = [
        row for row in _sessions(session, external_id, lock=True) if row.status == "complete"
    ]
    for row in finished:
        if not row.cv_removed:
            forget_analysis(row)
        # An older proposal was replaced by this one.
        row.diagnosis = None
    if finished:
        finished[0].diagnosis = confirmed.model_dump(mode="json")


def _confirmed(profile: Profile | None) -> dict[str, Any] | None:
    envelope = profile.diagnosis if profile else None
    if not envelope or envelope.get("version") != PROFILE_DIAGNOSIS_VERSION:
        return None
    return (envelope.get("intake") or {}).get("cv_signals")


def _held(raw: dict[str, Any] | None) -> CvSignals | None:
    signals = CvSignals.model_validate(raw) if raw else None
    return None if signals is None or signals.is_empty() else signals


def _profile(session: Session, external_id: str) -> Profile | None:
    owner = get_owner(session, external_id, lock=True)
    return session.scalar(select(Profile).where(Profile.user_id == owner.id))


def read_cv_data(session: Session, external_id: str) -> CvData:
    owner = get_owner(session, external_id)
    profile = session.scalar(select(Profile).where(Profile.user_id == owner.id))
    waiting = (_held(row.cv_signals) for row in _sessions(session, external_id))
    return CvData(
        confirmed=_held(_confirmed(profile)), waiting=next(filter(None, waiting), None),
    )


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
    for row in _sessions(session, external_id, lock=True):
        if not row.cv_removed:
            forget_analysis(row)
    session.commit()
