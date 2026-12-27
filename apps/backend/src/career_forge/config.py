from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from career_forge.identity_method import (
    IdentityMethod,
    resolve_identity_method,
)

# Source-controlled local default — never valid when ENV=production (CAR-83).
DEV_JWT_SECRET = "career-forge-dev-jwt-secret-change-me-32b+"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = "http://localhost:3000"
    database_url: str = (
        "postgresql+psycopg://careerforge:careerforge@localhost:5432/careerforge"
    )
    env: str = "production"
    debug: bool = False
    log_dir: str = "logs"
    diagnosis_interview_model: str = "gpt-5.6-luna"

    # Cost instrumentation (CAR-6) — hard stop pool + per-user forge cap
    monthly_api_budget_brl: float = 500.0
    forge_cap_per_user_month: int = 2
    cost_p95_brl_per_run: float = 1.3639  # F2 re-cost forge P95 (CAR-33; docs/reports/2026-08-06-cost-gate.md)
    cost_buffer_factor: float = 1.10

    # LABS01-251 — terms shown before she asks to delete the account. Empty says
    # that the term is not set yet. Fill in only what the team really does.
    account_deletion_days: int | None = Field(default=None, ge=1)
    backup_retention_days: int | None = Field(default=None, ge=1)

    # Auth scaffold (CAR-23 / ADR-003) — anon JWT; email OTP IdP in F3b (CAR-44)
    jwt_secret: str = DEV_JWT_SECRET
    jwt_anon_ttl_days: int = 90
    # CAR-26 — short-lived forge SSE stream ticket (Bearer → ?ticket=)
    jwt_stream_ticket_ttl_seconds: int = 300
    # CAR-27 — resume deep-link TTL (single-use + expiry)
    jwt_resume_ttl_days: int = 7
    # CAR-100 — learner OTP at product entry (ADR-005). false = pilot-list enter only.
    identity_email_otp: bool = True
    # CAR-102 / ADR-008 — empty derives from identity_email_otp (never password).
    identity_method: str = ""
    # CAR-104 — server-side Borderless password credential check (CF still mints JWT).
    borderless_signin_url: str = (
        "https://api.borderlesscoding.com/api/auth/signin"
    )
    borderless_signin_timeout_seconds: float = Field(default=2.5, ge=2.0, le=3.0)
    # CAR-128 — Fernet key for the stored Borderless access token. Required
    # when IDENTITY_METHOD=borderless_password. Empty is fine in other modes.
    borderless_token_encryption_key: str = ""
    # LABS01-199 — confidential Borderless OAuth client. Empty hides the control.
    borderless_oauth_client_id: str = ""
    borderless_oauth_client_secret: str = ""
    borderless_signup_url: str = "https://platform.borderlesscoding.com/sign-up"
    borderless_forgot_password_url: str = (
        "https://platform.borderlesscoding.com/forgot-password"
    )
    # CAR-44 — email OTP (6-digit); mailer=log for local, resend|ses for prod
    otp_ttl_seconds: int = 600
    otp_rate_limit_per_email: int = 5
    otp_rate_limit_per_ip: int = 20
    otp_rate_limit_window_seconds: int = 600
    mailer_backend: str = "log"  # log | smtp | resend | ses
    mail_from: str = "Career Forge <noreply@careerforge.local>"
    # LABS01-170 — empty skips the access-desk notice. A failed notice still keeps the note.
    feedback_notify_email: str = ""
    smtp_password: str = ""
    resend_api_key: str = ""
    aws_ses_region: str = ""
    # CAR-45 — membership soft label (stub allowlist until Borderless HTTP is live)
    membership_backend: str = "stub"  # stub | http
    membership_stub_allowlist: str = ""  # email:base,email:psp
    borderless_members_url: str = ""  # GET {url}?email=
    borderless_members_token: str = ""
    # CAR-46/CAR-57 — Stripe entitlement before diagnosis/forge for external learners
    frontend_url: str = "http://localhost:3300/career-forge"
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_id: str = ""
    # CAR-75 — Operator console identity (distinct from learner Email OTP)
    operator_allowlist: str = ""  # email:both,email:access,email:editor
    operator_session_ttl_hours: int = 8
    operator_cookie_name: str = "cf_operator_session"
    operator_cookie_path: str = "/career-forge/operator"
    # LABS01-249 / ADR-012 — Email identity session cookie
    email_session_cookie_name: str = "cf_email_session"
    email_session_cookie_path: str = "/career-forge"
    pending_adopt_cookie_name: str = "cf_pending_adopt"
    pending_adopt_ttl_seconds: int = 600
    # LABS01-90 — empty skips the post-forge Video Reference pass. No retry.
    youtube_api_key: str = ""
    # Sentry — empty DSN disables the SDK. DSNs stay in env, not git.
    sentry_dsn: str = ""
    sentry_environment: str = ""
    sentry_release: str = ""

    @property
    def operator_cookie_path_resolved(self) -> str:
        """Browser path on Labs; root path in local/test so API ``/operator/*`` receives the cookie."""
        if self.env.lower() in {"local", "test"}:
            return "/"
        return self.operator_cookie_path

    @property
    def email_session_cookie_path_resolved(self) -> str:
        """Labs cookie is scoped to ``/career-forge``; local/test uses ``/``."""
        if self.env.lower() in {"local", "test"}:
            return "/"
        return self.email_session_cookie_path

    @field_validator("account_deletion_days", "backup_retention_days", mode="before")
    @classmethod
    def _empty_term_is_unset(cls, value: object) -> object:
        """Compose passes an unset variable as an empty string."""
        return None if value == "" else value

    @field_validator("identity_method")
    @classmethod
    def _normalize_identity_method(cls, value: str) -> str:
        raw = (value or "").strip().lower()
        if not raw:
            return ""
        resolve_identity_method(identity_method=raw, identity_email_otp=True)
        return raw

    def resolved_identity_method(self) -> IdentityMethod:
        return resolve_identity_method(
            identity_method=self.identity_method,
            identity_email_otp=self.identity_email_otp,
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def local_file_logging(self) -> bool:
        return self.debug or self.env.lower() == "local"


settings = Settings()


def assert_borderless_token_key() -> None:
    """Refuse password mode without a key that can seal the Borderless token."""
    from career_forge.identity_method import BORDERLESS_PASSWORD
    from cryptography.fernet import Fernet

    if settings.resolved_identity_method() != BORDERLESS_PASSWORD:
        return
    key = settings.borderless_token_encryption_key.strip()
    if not key:
        raise RuntimeError(
            "BORDERLESS_TOKEN_ENCRYPTION_KEY is required when "
            "IDENTITY_METHOD=borderless_password"
        )
    try:
        Fernet(key.encode())
    except (ValueError, TypeError) as exc:
        raise RuntimeError(
            "BORDERLESS_TOKEN_ENCRYPTION_KEY must be a Fernet key"
        ) from exc


def assert_production_jwt_secret() -> None:
    """Refuse to boot production with the public default JWT secret."""
    if settings.env.lower() != "production":
        return
    if settings.jwt_secret == DEV_JWT_SECRET:
        raise RuntimeError(
            "JWT_SECRET must not equal the development default when ENV=production. "
            "Generate one with: openssl rand -base64 48"
        )
