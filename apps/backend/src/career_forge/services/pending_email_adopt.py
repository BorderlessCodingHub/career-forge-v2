"""Server-side pending adopt for resume / OTP conflict (LABS01-249)."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from career_forge.config import settings
from career_forge.db.models.pending_email_adopt import PendingEmailAdopt


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def cleanup_expired_pending_adopts(session: Session) -> None:
    now = datetime.now(UTC)
    session.execute(delete(PendingEmailAdopt).where(PendingEmailAdopt.expires_at <= now))


def create_pending_adopt(session: Session, *, external_id: str) -> str:
    """Store a pending adopt and return the browser-binding token."""
    cleanup_expired_pending_adopts(session)
    token = secrets.token_urlsafe(32)
    session.add(
        PendingEmailAdopt(
            token_hash=_hash_token(token),
            external_id=external_id,
            expires_at=datetime.now(UTC) + timedelta(seconds=settings.pending_adopt_ttl_seconds),
        ),
    )
    session.commit()
    return token


def _row_for_token(session: Session, token: str | None) -> PendingEmailAdopt | None:
    if not token or not token.strip():
        return None
    cleanup_expired_pending_adopts(session)
    row = session.scalar(
        select(PendingEmailAdopt).where(PendingEmailAdopt.token_hash == _hash_token(token.strip())),
    )
    if row is None:
        return None
    expires = row.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires <= datetime.now(UTC):
        session.delete(row)
        session.commit()
        return None
    return row


def discard_pending_adopt(session: Session, token: str | None) -> None:
    row = _row_for_token(session, token)
    if row is not None:
        session.delete(row)
    session.commit()


def consume_pending_adopt(session: Session, token: str | None) -> str | None:
    """Return the owner ``external_id`` and delete the pending row."""
    row = _row_for_token(session, token)
    if row is None:
        session.commit()
        return None
    external_id = row.external_id
    session.delete(row)
    session.commit()
    return external_id
