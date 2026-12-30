"""Share + resume forge deep-link tokens (CAR-27 / ADR-003 / CAR-47)."""

from __future__ import annotations

import hashlib
import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, TypedDict

from pydantic import ValidationError
from sqlalchemy import ColumnElement, and_, func, select, update
from sqlalchemy.orm import Session, joinedload

from career_forge.auth.jwt_tokens import EMAIL_PROVIDER
from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings
from career_forge.db.models.forge_access_token import (
    ROLE_RESUME,
    ROLE_SHARE,
    ForgeAccessToken,
)
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.study import StudyEvidence
from career_forge.db.repositories.user import ensure_user, get_by_external_id
from career_forge.errors import BadRequestError, ConflictError, GoneError, NotFoundError
from career_forge.schemas.common import SkillStatus
from career_forge.schemas.forge_access_tokens import (
    ForgeShareSummary,
    SharedRoadmap,
    SharePreview,
)
from career_forge.schemas.roadmap import RoadmapNode, RoadmapResponse, RoadmapTrack
from career_forge.schemas.study import EvidencePick
from career_forge.services.account_lock import lock_active_account
from career_forge.services.forge_artifacts import (
    ForgeArtifactNotFoundError,
    live_user_skill_nodes,
    roadmap_from_snapshot,
)
from career_forge.services.forge_persistence import artifact_title
from career_forge.services.learner_letter_url import learner_letter_url
from career_forge.services.mailer import Mailer, get_mailer
from career_forge.services.shared_evidence import pick_evidence

_DEMO_EMAIL_SUFFIX = "@demo.careerforge.local"


class TokenMintResult(TypedDict):
    token: str
    path: str


class ShareMintResult(TokenMintResult):
    id: int
    created_at: datetime
    expires_at: datetime


class ResumeConsumeResult(TypedDict):
    access_token: str
    external_id: str
    token_type: str


class ResumeEmailResult(TypedDict):
    ok: bool
    email: str
    path: str


class ForgeAccessTokenNotFoundError(NotFoundError):
    """Share/resume token missing, revoked, or expired."""


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _mint_raw_token() -> str:
    return secrets.token_urlsafe(32)


def _owned_artifact(
    session: Session,
    external_id: str,
    public_id: uuid.UUID,
) -> ForgeArtifact:
    user = ensure_user(session, external_id)
    artifact = session.scalar(
        select(ForgeArtifact).where(
            ForgeArtifact.public_id == public_id,
            ForgeArtifact.user_id == user.id,
        ),
    )
    if artifact is None:
        raise ForgeArtifactNotFoundError("Forge artifact not found")
    return artifact


def _public_roadmap(roadmap: RoadmapResponse) -> RoadmapResponse:
    """Allow only map titles and approval. Never copy a private node wholesale."""
    return RoadmapResponse(
        track=RoadmapTrack(id=roadmap.track.id, title=roadmap.track.title),
        categories=roadmap.categories,
        nodes=[
            RoadmapNode(
                node_id=node.node_id,
                title=node.title,
                category=node.category,
                sort_order=node.sort_order,
                status=(
                    SkillStatus.APROVADO
                    if node.status == SkillStatus.APROVADO
                    else SkillStatus.RECOMENDADO
                ),
            )
            for node in roadmap.nodes
        ],
    )


def _current_public_roadmap(
    session: Session, external_id: str, artifact: ForgeArtifact,
) -> RoadmapResponse:
    """What a link created now would show: approvals come from the live Roadmap."""
    live = live_user_skill_nodes(session, external_id, artifact)
    nodes = [node.model_dump(mode="json") for node in live]
    # Transient, never added to the session.
    current = ForgeArtifact(goal_id=artifact.goal_id, snapshot=nodes)
    roadmap = _public_roadmap(roadmap_from_snapshot(current))
    if artifact.title != artifact_title(artifact.goal_id):
        roadmap.track.title = artifact.title
    return roadmap


def _copy_to_share(
    session: Session, external_id: str, artifact: ForgeArtifact, pick: EvidencePick,
) -> dict[str, Any]:
    """What she approves now. Her evidence ids stay in it, to honour a later deletion."""
    roadmap = _current_public_roadmap(session, external_id, artifact)
    titles = {node.node_id: node.title for node in roadmap.nodes}
    picked = pick_evidence(
        session, pick,
        StudyEvidence.user_id == artifact.user_id, StudyEvidence.artifact_id == artifact.id,
    )
    return {
        **roadmap.model_dump(mode="json", exclude_defaults=True),
        "evidence": [
            {
                "id": str(row.id),
                "node_title": titles.get(row.skill_node_id, row.skill_node_id),
                "kind": row.kind,
                "title": row.title,
                "body": row.body,
            }
            for row in picked
        ],
    }


def _as_shared(snapshot: dict[str, Any]) -> SharedRoadmap:
    """A stored copy as anyone with the link reads it."""
    roadmap = _public_roadmap(RoadmapResponse.model_validate(snapshot))
    return SharedRoadmap(**dict(roadmap), evidence=snapshot.get("evidence") or [])


def _version(snapshot: dict[str, Any]) -> str:
    return hashlib.sha256(json.dumps(snapshot, sort_keys=True).encode()).hexdigest()


def preview_share(
    session: Session, external_id: str, public_id: uuid.UUID, pick: EvidencePick,
) -> SharePreview:
    artifact = _owned_artifact(session, external_id, public_id)
    copy = _copy_to_share(session, external_id, artifact, pick)
    return SharePreview(**dict(_as_shared(copy)), version=_version(copy))


def create_share_token(
    session: Session,
    external_id: str,
    public_id: uuid.UUID,
    *,
    expires_in_days: int,
    pick: EvidencePick | None = None,
    preview_version: str | None = None,
) -> ShareMintResult:
    artifact = _owned_artifact(session, external_id, public_id)
    lock_active_account(session, artifact.user_id)
    snapshot = _copy_to_share(session, external_id, artifact, pick or EvidencePick())
    if not preview_version or preview_version != _version(snapshot):
        session.rollback()
        raise ConflictError("The content changed after the preview")
    raw = _mint_raw_token()
    created_at = datetime.now(UTC)
    expires_at = created_at + timedelta(days=expires_in_days)
    row = ForgeAccessToken(
        artifact_id=artifact.id,
        role=ROLE_SHARE,
        token_hash=_hash_token(raw),
        created_at=created_at,
        expires_at=expires_at,
        shared_snapshot=snapshot,
    )
    session.add(row)
    session.flush()
    share_id = row.id
    session.commit()
    return {
        "id": share_id,
        "token": raw,
        "path": f"/share/{raw}",
        "created_at": created_at,
        "expires_at": expires_at,
    }


def create_resume_token(
    session: Session,
    external_id: str,
    public_id: uuid.UUID,
) -> TokenMintResult:
    artifact = _owned_artifact(session, external_id, public_id)
    lock_active_account(session, artifact.user_id)
    raw = _mint_raw_token()
    ttl_days = settings.jwt_resume_ttl_days
    row = ForgeAccessToken(
        artifact_id=artifact.id,
        role=ROLE_RESUME,
        token_hash=_hash_token(raw),
        expires_at=datetime.now(UTC) + timedelta(days=ttl_days),
    )
    session.add(row)
    session.commit()
    return {"token": raw, "path": f"/resume/{raw}"}


def email_resume_link(
    session: Session,
    *,
    external_id: str,
    provider: str,
    public_id: uuid.UUID,
    mailer: Mailer | None = None,
) -> ResumeEmailResult:
    """Mint a resume token and email it to the OTP-verified account address.

    Requires ``provider=email`` (CAR-44). Optional CAR-29 email store alone is
    not sufficient. Persists the token only after the mailer accepts the send.
    """
    if provider != EMAIL_PROVIDER:
        raise BadRequestError(
            "verify your email with OTP before requesting a resume email",
        )

    user = ensure_user(session, external_id)
    email = user.email
    if not email or email.endswith(_DEMO_EMAIL_SUFFIX):
        raise BadRequestError("no verified email on this account")

    artifact = _owned_artifact(session, external_id, public_id)
    lock_active_account(session, artifact.user_id)
    artifact_id, owner_id, locale = artifact.id, artifact.user_id, user.ui_locale
    # A mail server can take seconds. Do not hold her row, or a connection, meanwhile.
    session.rollback()
    raw = _mint_raw_token()
    path = f"/resume/{raw}"
    try:
        resume_url = learner_letter_url(
            path,
            base=settings.frontend_url,
            mailer_backend=settings.mailer_backend,
        )
        (mailer or get_mailer()).send_resume_link(
            to_email=email,
            resume_url=resume_url,
            locale=locale,
        )
        # She may have asked to delete the account meanwhile. Then the link opens nothing.
        lock_active_account(session, owner_id)
        session.add(
            ForgeAccessToken(
                artifact_id=artifact_id,
                role=ROLE_RESUME,
                token_hash=_hash_token(raw),
                expires_at=datetime.now(UTC) + timedelta(days=settings.jwt_resume_ttl_days),
            ),
        )
        session.commit()
    except Exception as exc:
        session.rollback()
        raise BadRequestError(
            "failed to send resume email — try again later",
        ) from exc
    return {"ok": True, "email": email, "path": path}


def _active_share():
    return and_(
        ForgeAccessToken.role == ROLE_SHARE,
        ForgeAccessToken.revoked_at.is_(None),
        ForgeAccessToken.expires_at > datetime.now(UTC),
        ForgeAccessToken.shared_snapshot.is_not(None),
    )


def list_share_tokens(session: Session, external_id: str) -> list[ForgeShareSummary]:
    """Every link that still opens, across the owner's forges."""
    user = get_by_external_id(session, external_id)
    if user is None:
        return []
    rows = session.execute(
        select(
            ForgeAccessToken.id,
            ForgeArtifact.public_id.label("forge_public_id"),
            ForgeArtifact.title.label("forge_title"),
            ForgeAccessToken.created_at,
            ForgeAccessToken.expires_at,
            ForgeAccessToken.legacy_share.label("is_legacy"),
            func.coalesce(
                func.jsonb_array_length(ForgeAccessToken.shared_snapshot["evidence"]), 0,
            ).label("evidence_count"),
        )
        .join(ForgeArtifact, ForgeArtifact.id == ForgeAccessToken.artifact_id)
        .where(ForgeArtifact.user_id == user.id, _active_share())
        .order_by(ForgeAccessToken.created_at.desc(), ForgeAccessToken.id.desc()),
    )
    return [ForgeShareSummary.model_validate(row) for row in rows.mappings()]


def _revoke_links(session: Session, *criteria: ColumnElement[bool]) -> int:
    """Revoke matching links, expired ones included, in the caller's transaction.

    An older release ignores expiry, so an expired row must not stay unrevoked.
    """
    result = session.execute(
        update(ForgeAccessToken)
        .where(ForgeAccessToken.revoked_at.is_(None), *criteria)
        .values(revoked_at=datetime.now(UTC), shared_snapshot=None),
    )
    return result.rowcount


def revoke_share_tokens(
    session: Session,
    external_id: str,
    public_id: uuid.UUID,
    *,
    share_id: int | None = None,
) -> int:
    artifact = _owned_artifact(session, external_id, public_id)
    criteria = [
        ForgeAccessToken.artifact_id == artifact.id,
        ForgeAccessToken.role == ROLE_SHARE,
    ]
    if share_id is not None:
        criteria.append(ForgeAccessToken.id == share_id)
    revoked = _revoke_links(session, *criteria)
    if share_id is not None and not revoked:
        raise ForgeAccessTokenNotFoundError("Share link not found")
    session.commit()
    return revoked


def revoke_account_links(session: Session, *, user_id: uuid.UUID) -> int:
    """Stop every share and resume link of this account."""
    owned = select(ForgeArtifact.id).where(ForgeArtifact.user_id == user_id)
    return _revoke_links(session, ForgeAccessToken.artifact_id.in_(owned))


def resolve_share(session: Session, token: str) -> SharedRoadmap:
    row = session.scalar(
        select(ForgeAccessToken).where(
            ForgeAccessToken.token_hash == _hash_token(token),
            _active_share(),
        ),
    )
    if row is None or not isinstance(row.shared_snapshot, dict):
        raise ForgeAccessTokenNotFoundError("Share link not found")
    snapshot = row.shared_snapshot
    try:
        if row.legacy_share:
            # Migration 042 froze artifact data. Never fall back to a live artifact.
            frozen = ForgeArtifact(goal_id=snapshot["goal_id"], snapshot=snapshot["snapshot"])
            return SharedRoadmap(**dict(_public_roadmap(roadmap_from_snapshot(frozen))))
        return _as_shared(snapshot)
    except (ValidationError, KeyError, TypeError, OSError) as exc:
        raise ForgeAccessTokenNotFoundError("Share link not found") from exc


def consume_resume(session: Session, token: str) -> ResumeConsumeResult:
    row = session.scalar(
        select(ForgeAccessToken)
        .options(
            joinedload(ForgeAccessToken.artifact).joinedload(ForgeArtifact.user),
        )
        .where(
            ForgeAccessToken.token_hash == _hash_token(token),
            ForgeAccessToken.role == ROLE_RESUME,
        ),
    )
    if row is None or row.revoked_at is not None:
        raise ForgeAccessTokenNotFoundError("Resume link not found")

    if row.consumed_at is not None:
        raise GoneError("Resume link already used")

    now = datetime.now(UTC)
    if row.expires_at is not None:
        expires = row.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        if expires <= now:
            raise GoneError("Resume link expired")

    owner = row.artifact.user
    external_id = owner.external_id
    if not external_id:
        # Fallback: ensure a stable external_id exists for JWT sub.
        external_id = f"user-{owner.id.hex[:8]}"
        owner.external_id = external_id
        # Also keep ensure_user path warm for callers.
        ensure_user(session, external_id)

    row.consumed_at = now
    session.commit()

    access_token = get_auth_provider().mint_email(external_id)
    return {
        "access_token": access_token,
        "external_id": external_id,
        "token_type": "bearer",
    }


def resume_conflicts_with_current_session(
    session: Session,
    *,
    current_external_id: str | None,
    owner_external_id: str,
) -> bool:
    """True when this browser already holds a different Email identity that has forges."""
    if not current_external_id or current_external_id == owner_external_id:
        return False
    user = get_by_external_id(session, current_external_id)
    if user is None:
        return False
    row = session.scalar(
        select(ForgeArtifact.id).where(ForgeArtifact.user_id == user.id).limit(1),
    )
    return row is not None
