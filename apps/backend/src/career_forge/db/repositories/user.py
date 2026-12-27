"""User repository — single entry for lookup/creation by external id (HAC-74).

Replaces the `_resolve_user` helper duplicated across services and the inline
demo-user upsert that was repeated in roadmap/validation/mock-interview.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.user import User


def get_by_external_id(
    session: Session, external_id: str, *, lock: bool = False
) -> User | None:
    """Return the user for an external (session) id, or None.

    ``lock`` re-reads the row and holds it until the transaction ends.
    """
    query = select(User).where(User.external_id == external_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return session.scalar(query)


def ensure_user(
    session: Session,
    external_id: str,
    *,
    display_name: str | None = None,
) -> User:
    """Get the user by external id, creating a demo-shaped record if missing."""
    user = get_by_external_id(session, external_id)
    if user is not None:
        return user
    user = User(
        external_id=external_id,
        display_name=display_name or external_id.replace("-", " ").title(),
        email=f"{external_id}@demo.careerforge.local",
    )
    session.add(user)
    session.flush()
    return user


def user_for_sign_in(session: Session, external_id: str) -> User:
    """The learner a new session may belong to.

    A browser can still hold the id of an account that was erased. That account
    stays closed, and she starts with a new one.
    """
    user = ensure_user(session, external_id)
    if user.deletion_completed_at is None:
        return user
    return ensure_user(session, f"user-{uuid.uuid4()}")


def has_placeholder_name(user: User) -> bool:
    """True while nobody told us her name and it still comes from the external id."""
    if not user.external_id:
        return False
    return user.display_name == user.external_id.replace("-", " ").title()
