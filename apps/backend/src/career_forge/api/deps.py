"""FastAPI dependencies for authenticated identity (ADR-003 / CAR-57)."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, Request

from career_forge.identity_method import PILOT_ENTER
from career_forge.auth.jwt_tokens import EMAIL_PROVIDER
from career_forge.auth.principal import AuthPrincipal
from career_forge.config import settings
from career_forge.db.repositories.user import get_by_external_id
from career_forge.db.session import SessionLocal
from career_forge.errors import NOT_ALLOWED_CODE, NOT_ALLOWED_MESSAGE, ForbiddenError
from career_forge.services.billing_pilot_emails import pilot_email_is_listed


def get_session_principal(request: Request) -> AuthPrincipal:
    """Who holds the session, also when the account is closed.

    Only for what a closed account still needs: its receipt, and signing out.
    """
    principal = getattr(request.state, "principal", None)
    if principal is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return principal


def _is_closed(principal: AuthPrincipal) -> bool:
    # A session of its own: the one of the route keeps its connection until the answer ends.
    with SessionLocal() as db:
        owner = get_by_external_id(db, principal.external_id)
        return owner is not None and owner.deletion_completed_at is not None


def get_principal(
    principal: Annotated[AuthPrincipal, Depends(get_session_principal)],
) -> AuthPrincipal:
    """Return principal set by :class:`BearerAuthMiddleware`, unless the account is closed."""
    if _is_closed(principal):
        raise ForbiddenError("Account closed", code="account_closed")
    return principal


def get_external_id(principal: Annotated[AuthPrincipal, Depends(get_principal)]) -> str:
    """Stable external user id from Bearer ``sub`` — prefer over body/query ``user_id``."""
    return principal.external_id


def require_email_provider(
    principal: Annotated[AuthPrincipal, Depends(get_principal)],
) -> AuthPrincipal:
    """Product-loop routes require Career Forge email identity (ADR-005 / CAR-100)."""
    _require_email(principal)
    if settings.resolved_identity_method() != PILOT_ENTER:
        return principal
    with SessionLocal() as db:
        user = get_by_external_id(db, principal.external_id)
        if user is None or not pilot_email_is_listed(db, user.email):
            raise ForbiddenError(NOT_ALLOWED_MESSAGE, code=NOT_ALLOWED_CODE)
    return principal


def _require_email(principal: AuthPrincipal) -> None:
    if principal.provider != EMAIL_PROVIDER:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "email_identity_required",
                "message": "Email identity required for this action",
            },
        )


def get_email_external_id(
    principal: Annotated[AuthPrincipal, Depends(require_email_provider)],
) -> str:
    return principal.external_id


def get_receipt_external_id(
    principal: Annotated[AuthPrincipal, Depends(get_session_principal)],
) -> str:
    """The deletion receipt opens for a closed account, which has no email left to check."""
    if _is_closed(principal):
        _require_email(principal)
        return principal.external_id
    return require_email_provider(principal).external_id


ExternalId = Annotated[str, Depends(get_external_id)]
EmailExternalId = Annotated[str, Depends(get_email_external_id)]
ReceiptExternalId = Annotated[str, Depends(get_receipt_external_id)]
