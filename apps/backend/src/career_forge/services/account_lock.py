"""Serialize new account access against revocation and a pending deletion."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.user import User
from career_forge.errors import ForbiddenError


def lock_active_account(session: Session, user_id: uuid.UUID) -> None:
    """Lock the owner's row until commit. Reject an account pending deletion."""
    owner = session.scalar(
        select(User.id)
        .where(User.id == user_id, User.deletion_requested_at.is_(None))
        .with_for_update()
    )
    if owner is None:
        raise ForbiddenError("Account deletion pending", code="account_deletion_pending")
