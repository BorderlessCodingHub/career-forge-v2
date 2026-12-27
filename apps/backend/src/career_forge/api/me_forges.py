"""Bearer-scoped forge artifact list + open + share/resume mint (CAR-25/27/29/47)."""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from career_forge.api.deps import ExternalId, get_principal
from career_forge.auth.principal import AuthPrincipal
from career_forge.db.session import get_db
from career_forge.schemas.forge_access_tokens import (
    ForgeLinkMintResponse,
    ForgeShareListResponse,
    ForgeShareMintRequest,
    ForgeShareMintResponse,
    ForgeShareRevokeResponse,
    ResumeEmailResponse,
    SharePreview,
)
from career_forge.schemas.forge_artifacts import (
    ForgeArtifactListResponse,
    ForgeArtifactSummary,
    ForgeArtifactUpdateRequest,
)
from career_forge.schemas.roadmap import RoadmapResponse
from career_forge.schemas.study import EvidencePick
from career_forge.services import forge_access_tokens as forge_access_tokens_service
from career_forge.services import forge_artifacts as forge_artifacts_service

router = APIRouter()


@router.get("/forges", response_model=ForgeArtifactListResponse)
def list_my_forges(
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> ForgeArtifactListResponse:
    rows = forge_artifacts_service.list_forges(db, external_id)
    return ForgeArtifactListResponse(
        items=[ForgeArtifactSummary.model_validate(forge_artifacts_service.artifact_summary(row)) for row in rows],
    )


@router.patch("/forges/{public_id}", response_model=ForgeArtifactSummary)
def update_my_forge(
    public_id: UUID,
    body: ForgeArtifactUpdateRequest,
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> ForgeArtifactSummary:
    row = forge_artifacts_service.update_forge_title(
        db, external_id, public_id, body.title,
    )
    return ForgeArtifactSummary.model_validate(
        forge_artifacts_service.artifact_summary(row),
    )


@router.post("/forges/{public_id}/open", response_model=RoadmapResponse)
def open_my_forge(
    public_id: UUID,
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> RoadmapResponse:
    return forge_artifacts_service.open_forge(db, external_id, public_id)


@router.post("/forges/{public_id}/share", response_model=ForgeShareMintResponse)
def mint_share_link(
    public_id: UUID,
    external_id: ExternalId,
    body: ForgeShareMintRequest = ForgeShareMintRequest(),
    db: Session = Depends(get_db),
) -> ForgeShareMintResponse:
    result = forge_access_tokens_service.create_share_token(
        db, external_id, public_id, expires_in_days=body.expires_in_days, pick=body,
        preview_version=body.preview_version,
    )
    return ForgeShareMintResponse.model_validate(result)


@router.get("/forges/{public_id}/share-preview", response_model=SharePreview)
def preview_share_link(
    public_id: UUID,
    external_id: ExternalId,
    pick: Annotated[EvidencePick, Query()],
    db: Session = Depends(get_db),
) -> SharePreview:
    """Exactly what a link created now would show."""
    return forge_access_tokens_service.preview_share(db, external_id, public_id, pick)


@router.get("/shares", response_model=ForgeShareListResponse)
def list_share_links(
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> ForgeShareListResponse:
    items = forge_access_tokens_service.list_share_tokens(db, external_id)
    return ForgeShareListResponse(items=items)


@router.delete("/forges/{public_id}/shares/{share_id}", response_model=ForgeShareRevokeResponse)
def revoke_share_link(
    public_id: UUID,
    share_id: int,
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> ForgeShareRevokeResponse:
    revoked = forge_access_tokens_service.revoke_share_tokens(
        db, external_id, public_id, share_id=share_id,
    )
    return ForgeShareRevokeResponse(revoked=revoked)


@router.post("/forges/{public_id}/resume", response_model=ForgeLinkMintResponse)
def mint_resume_link(
    public_id: UUID,
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> ForgeLinkMintResponse:
    result = forge_access_tokens_service.create_resume_token(db, external_id, public_id)
    return ForgeLinkMintResponse.model_validate(result)


@router.post("/forges/{public_id}/resume/email", response_model=ResumeEmailResponse)
def email_resume_link(
    public_id: UUID,
    principal: Annotated[AuthPrincipal, Depends(get_principal)],
    db: Session = Depends(get_db),
) -> ResumeEmailResponse:
    result = forge_access_tokens_service.email_resume_link(
        db,
        external_id=principal.external_id,
        provider=principal.provider,
        public_id=public_id,
    )
    return ResumeEmailResponse.model_validate(result)


@router.post("/forges/{public_id}/share/revoke", response_model=ForgeShareRevokeResponse)
def revoke_share_links(
    public_id: UUID,
    external_id: ExternalId,
    db: Session = Depends(get_db),
) -> ForgeShareRevokeResponse:
    revoked = forge_access_tokens_service.revoke_share_tokens(db, external_id, public_id)
    return ForgeShareRevokeResponse(revoked=revoked)
