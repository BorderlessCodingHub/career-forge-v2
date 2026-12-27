"""Bearer principal profile + optional email store (CAR-29)."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.profile import Profile
from career_forge.db.models.user import User
from career_forge.db.repositories.user import ensure_user, get_by_external_id, has_placeholder_name
from career_forge.errors import ConflictError
from career_forge.schemas.me_profile import MeProfileResponse, MeProfileUpdateRequest
from career_forge.schemas.profile_diagnosis import (
    PROFILE_DIAGNOSIS_VERSION,
    parse_profile_diagnosis,
)
from career_forge.services.entitlement import profile_checkout_available
from career_forge.services.soft_gate import enrich_diagnosis_soft_gate

_DEMO_EMAIL_SUFFIX = "@demo.careerforge.local"


def get_me_profile(session: Session, external_id: str) -> MeProfileResponse:
    user = get_by_external_id(session, external_id)
    if user is None:
        return MeProfileResponse(
            external_id=external_id,
            checkout_available=False,
        )

    profile = session.scalar(select(Profile).where(Profile.user_id == user.id))
    record = parse_profile_diagnosis(profile.diagnosis) if profile else None
    diagnosis = (
        enrich_diagnosis_soft_gate(record.diagnosis) if record is not None else None
    )
    return MeProfileResponse(
        external_id=external_id,
        display_name=None if has_placeholder_name(user) else user.display_name,
        email=public_email(user.email),
        membership_label=user.membership_label,
        membership_entitled=bool(user.membership_entitled),
        billing_entitled=bool(user.billing_entitled),
        checkout_available=profile_checkout_available(session, external_id),
        has_diagnosis=record is not None,
        diagnosis=diagnosis,
        intake=record.intake if record else None,
        ui_locale=_public_locale(user.ui_locale),
    )


def update_me_profile(session: Session, external_id: str, body: MeProfileUpdateRequest) -> None:
    """The answers live in the diagnosis she confirmed. Without one, only the name can change."""
    changes = body.model_dump(exclude_unset=True)
    user = ensure_user(session, external_id)
    if "display_name" in changes:
        user.display_name = changes.pop("display_name")
    if changes:
        profile = session.scalar(
            select(Profile).where(Profile.user_id == user.id).with_for_update(),
        )
        record = parse_profile_diagnosis(profile.diagnosis) if profile else None
        if profile is None or record is None:
            raise ConflictError("No confirmed diagnosis to change")
        raw = profile.diagnosis
        profile.diagnosis = {
            "version": PROFILE_DIAGNOSIS_VERSION,
            "diagnosis": raw["diagnosis"] if "diagnosis" in raw else raw,
            "intake": record.intake.model_copy(update=changes).model_dump(mode="json"),
        }
        if "motivation" in changes:
            profile.motivation = changes["motivation"]
    session.commit()


def update_me_email(session: Session, external_id: str, email: str) -> str:
    """Store optional recovery email. Replaces synthetic demo emails safely."""
    user = ensure_user(session, external_id)

    other = session.scalar(
        select(User).where(User.email == email, User.id != user.id),
    )
    if other is not None:
        raise ConflictError("email already in use")

    user.email = email
    session.commit()
    session.refresh(user)
    return email


def update_me_locale(session: Session, external_id: str, locale: str) -> str:
    """Store the learner's explicit catalog choice. Null stays English."""
    user = ensure_user(session, external_id)
    user.ui_locale = locale
    session.commit()
    session.refresh(user)
    return locale


def _public_locale(value: str | None) -> str | None:
    if value in ("en", "pt-BR"):
        return value
    return None


def public_email(email: str | None) -> str | None:
    """Hide synthetic demo emails from clients (treat as unset)."""
    if not email or email.endswith(_DEMO_EMAIL_SUFFIX):
        return None
    return email
