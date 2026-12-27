"""Bearer-scoped profile + optional email (CAR-29)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId, ExternalId
from career_forge.db.session import get_db
from career_forge.schemas.me_profile import (
    MeEmailUpdateRequest,
    MeEmailUpdateResponse,
    MeLocaleUpdateRequest,
    MeLocaleUpdateResponse,
    MeProfileResponse,
    MeProfileUpdateRequest,
)
from career_forge.services import me_profile as me_profile_service

router = APIRouter()


@router.get("/profile", response_model=MeProfileResponse)
def get_my_profile(
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> MeProfileResponse:
    return me_profile_service.get_me_profile(db, external_id)


@router.patch("/profile")
def update_my_profile(
    body: MeProfileUpdateRequest,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> MeProfileResponse:
    """Her name, and what the next Roadmap may start from."""
    me_profile_service.update_me_profile(db, external_id, body)
    return me_profile_service.get_me_profile(db, external_id)


@router.patch("/email", response_model=MeEmailUpdateResponse)
def update_my_email(
    body: MeEmailUpdateRequest,
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> MeEmailUpdateResponse:
    email = me_profile_service.update_me_email(db, external_id, body.email)
    return MeEmailUpdateResponse(email=email)


@router.patch("/locale", response_model=MeLocaleUpdateResponse)
def update_my_locale(
    body: MeLocaleUpdateRequest,
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> MeLocaleUpdateResponse:
    me_profile_service.update_me_locale(db, external_id, body.locale)
    return MeLocaleUpdateResponse(locale=body.locale)
