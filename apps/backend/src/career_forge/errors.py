"""Domain errors — transport-agnostic, mapped to HTTP at the API boundary (HAC-76).

Services raise these instead of FastAPI HTTPException so they stay free of the
transport layer. `main.py` registers a handler that maps `status_code` 1:1, so
observable HTTP responses are unchanged.
"""

from __future__ import annotations

from typing import Literal

QuotaExhaustedCode = Literal["global_pool", "per_user_cap"]

QUOTA_EXHAUSTED_MESSAGE = (
    "experimental quota exhausted — come back on day 1 of next month"
)


class DomainError(Exception):
    """Base domain error. `status_code` maps to the HTTP status at the boundary."""

    status_code: int = 400


class NotFoundError(DomainError):
    status_code = 404


class GoneError(DomainError):
    """Resource existed but is no longer usable (e.g. consumed resume token)."""

    status_code = 410


class NodeNotFoundError(NotFoundError):
    """Roadmap node not found for the user."""


class ChecklistItemNotFoundError(DomainError):
    """Unknown checklist item id for a node (bad request)."""

    status_code = 400


class MockInterviewSessionNotFoundError(NotFoundError):
    """MCQ mock interview session id not found or expired."""


class ProfileNotFoundError(NotFoundError):
    """No confirmed diagnosis/profile for the user."""


class ConflictError(DomainError):
    """Resource conflict (e.g. unique email already taken)."""

    status_code = 409


class EmailOwnedConflictError(ConflictError):
    """OTP verify hit an email already owned by another account (CAR-44 chooser)."""

    def __init__(self, existing: dict[str, object]) -> None:
        cleaned = dict(existing)
        cleaned.pop("access_token", None)
        self.existing = cleaned
        super().__init__("email already linked to another account")


class BadRequestError(DomainError):
    """Invalid client input that is not a schema-validation failure."""

    status_code = 400


class AssessmentUnavailableError(DomainError):
    """The attempt could not be graded. Nothing was recorded."""

    status_code = 503

    def __init__(self) -> None:
        super().__init__("The attempt could not be graded. It was not recorded — try again.")


class RateLimitedError(DomainError):
    """Client exceeded OTP request rate limits (CAR-44)."""

    status_code = 429


class InvalidCredentialsError(DomainError):
    status_code = 401

    def __init__(self) -> None:
        super().__init__("Invalid email or password")


class EmailUnconfirmedError(DomainError):
    status_code = 403

    def __init__(self) -> None:
        super().__init__("Email is not confirmed")


class MailDeliveryError(DomainError):
    status_code = 503

    def __init__(self) -> None:
        super().__init__("Could not send the email")


class InvalidBorderlessCredentialsError(DomainError):
    status_code = 401

    def __init__(self) -> None:
        super().__init__("Invalid email or password")


class BorderlessEmailUnverifiedError(DomainError):
    status_code = 403

    def __init__(self) -> None:
        super().__init__("Borderless email must be verified")


class BorderlessIdentityMismatchError(DomainError):
    status_code = 409

    def __init__(self) -> None:
        super().__init__("Borderless account identity mismatch")


class BorderlessOAuthFailedError(DomainError):
    status_code = 400

    def __init__(self) -> None:
        super().__init__("Sign-in with Borderless did not finish")


class BorderlessSigninUnavailableError(DomainError):
    status_code = 503

    def __init__(self) -> None:
        super().__init__("Borderless signin temporarily unavailable")


class BorderlessRateLimitedError(DomainError):
    status_code = 429

    def __init__(self, *, retry_after: str | None) -> None:
        self.retry_after = retry_after
        super().__init__("Too many signin attempts — try again later")


NOT_ALLOWED_CODE = "not_allowed"
NOT_ALLOWED_MESSAGE = "not allowed"


class ForbiddenError(DomainError):
    """Authenticated or identified client lacks permission (CAR-75 Operator allowlist)."""

    status_code = 403

    def __init__(self, message: str, *, code: str) -> None:
        self.code = code
        super().__init__(message)


class QuotaExhaustedError(DomainError):
    """Global pool or per-user forge cap exhausted (CAR-6 kill-switch)."""

    status_code = 429

    def __init__(self, code: QuotaExhaustedCode) -> None:
        self.code = code
        super().__init__(QUOTA_EXHAUSTED_MESSAGE)


PAYWALL_MESSAGE = "Your included forge is spent. USD $7/mo continues Career Forge."
PAYWALL_CODE = "paywall"
MONTHLY_FORGE_CEILING_MESSAGE = (
    "Two forges are already complete this month. The next one waits until next month."
)
MONTHLY_FORGE_CEILING_CODE = "monthly_forge_ceiling"


class PaywallError(DomainError):
    """External user blocked after the lifetime forge (CAR-130)."""

    status_code = 402

    def __init__(self, *, checkout_available: bool) -> None:
        self.code = PAYWALL_CODE
        self.checkout_available = checkout_available
        super().__init__(PAYWALL_MESSAGE)


class MonthlyForgeCeilingError(DomainError):
    """BASE or PSP already completed two forges in this UTC month (CAR-130)."""

    status_code = 409

    def __init__(self) -> None:
        self.code = MONTHLY_FORGE_CEILING_CODE
        super().__init__(MONTHLY_FORGE_CEILING_MESSAGE)
