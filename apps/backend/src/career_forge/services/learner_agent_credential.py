"""Create, list, revoke, and authenticate a Learner agent credential (ADR-011).

The open browser session is not a proof. Creation consumes a Career Forge
password or a new OTP sent to the account email. The secret is returned once.
"""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from career_forge.config import settings
from career_forge.db.models.email_otp import AGENT_OTP_PROVIDER, EmailOtp
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.user import User
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import BadRequestError, DomainError, NotFoundError
from career_forge.services import otp as otp_service
from career_forge.services.career_forge_password import verify_password
from career_forge.services.mailer import get_mailer

_PROOF_REQUIRED = "Send a Career Forge password or an email code"
_NAME_REQUIRED = "Name the credential"
_NO_EMAIL = "This account has no email"
_BAD_CODE = "invalid or expired code"
_SECRET_PREFIX = "cfag_"


class FreshProofRejected(DomainError):
    status_code = 401

    def __init__(self) -> None:
        super().__init__("Career Forge password was not accepted")


class LearnerAgentCredentialRejected(DomainError):
    status_code = 401

    def __init__(self) -> None:
        super().__init__("Learner agent credential required")


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _generate_code() -> str:
    """Cryptographically random 6-digit code (tests may monkeypatch)."""
    return f"{secrets.randbelow(1_000_000):06d}"


def _new_secret() -> str:
    return _SECRET_PREFIX + secrets.token_urlsafe(32)


def _user(session: Session, external_id: str) -> User:
    user = get_by_external_id(session, external_id)
    if user is None:
        raise BadRequestError("Email identity required")
    return user


def _clean_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned or len(cleaned) > 80:
        raise BadRequestError(_NAME_REQUIRED)
    return cleaned


def request_proof_code(
    session: Session,
    *,
    external_id: str,
    client_ip: str,
) -> int:
    """Mail a fresh code to the account email. Does not open a session."""
    user = _user(session, external_id)
    if not user.email:
        raise BadRequestError(_NO_EMAIL)
    otp_service._check_rate_limit(
        email=user.email,
        client_ip=client_ip,
        key_prefix="agent:",
    )
    code = _generate_code()
    now = datetime.now(UTC)
    expires_at = now + timedelta(seconds=settings.otp_ttl_seconds)
    session.execute(
        update(EmailOtp)
        .where(
            EmailOtp.email == user.email,
            EmailOtp.provider == AGENT_OTP_PROVIDER,
            EmailOtp.consumed_at.is_(None),
        )
        .values(consumed_at=now),
    )
    session.add(
        EmailOtp(
            email=user.email,
            provider=AGENT_OTP_PROVIDER,
            code_hash=_hash(code),
            expires_at=expires_at,
        ),
    )
    session.commit()
    get_mailer().send_otp(to_email=user.email, code=code, locale=user.ui_locale)
    return settings.otp_ttl_seconds


def _accept_password(user: User, password: str) -> None:
    if not user.password_hash or not verify_password(password, user.password_hash):
        raise FreshProofRejected()


def _accept_code(session: Session, user: User, code: str) -> None:
    if not user.email:
        raise BadRequestError(_BAD_CODE)
    now = datetime.now(UTC)
    row = session.scalar(
        select(EmailOtp)
        .where(
            EmailOtp.email == user.email,
            EmailOtp.provider == AGENT_OTP_PROVIDER,
            EmailOtp.consumed_at.is_(None),
        )
        .order_by(EmailOtp.created_at.desc()),
    )
    if row is None or row.code_hash != _hash(code.strip()):
        raise BadRequestError(_BAD_CODE)
    if row.expires_at <= now:
        row.consumed_at = now
        session.commit()
        raise BadRequestError(_BAD_CODE)
    row.consumed_at = now
    session.flush()


def grant_credential(
    session: Session,
    *,
    user: User,
    name: str,
) -> tuple[LearnerAgentCredential, str]:
    """Mint a credential for an Email identity. The caller hands the secret to the opener."""
    secret = _new_secret()
    row = LearnerAgentCredential(
        user_id=user.id,
        name=name,
        secret_hash=_hash(secret),
    )
    session.add(row)
    session.flush()
    return row, secret


def create_credential(
    session: Session,
    *,
    external_id: str,
    name: str,
    password: str | None,
    code: str | None,
) -> tuple[LearnerAgentCredential, str]:
    """Prove Email identity again, then return the secret once."""
    has_password = password is not None and password != ""
    has_code = bool(code and code.strip())
    if has_password == has_code:
        raise BadRequestError(_PROOF_REQUIRED)
    user = _user(session, external_id)
    cleaned = _clean_name(name)
    if has_password:
        _accept_password(user, password or "")
    else:
        _accept_code(session, user, code or "")
    secret = _new_secret()
    row = LearnerAgentCredential(
        user_id=user.id,
        name=cleaned,
        secret_hash=_hash(secret),
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return row, secret


def list_credentials(
    session: Session,
    *,
    external_id: str,
) -> list[LearnerAgentCredential]:
    user = _user(session, external_id)
    return list(
        session.scalars(
            select(LearnerAgentCredential)
            .where(
                LearnerAgentCredential.user_id == user.id,
                LearnerAgentCredential.revoked_at.is_(None),
            )
            .order_by(
                LearnerAgentCredential.created_at.asc(),
                LearnerAgentCredential.id.asc(),
            ),
        ).all(),
    )


def revoke_credential(
    session: Session,
    *,
    external_id: str,
    credential_id: uuid.UUID,
) -> None:
    user = _user(session, external_id)
    row = session.get(LearnerAgentCredential, credential_id)
    if row is None or row.user_id != user.id or row.revoked_at is not None:
        raise NotFoundError("Learner agent credential not found")
    row.revoked_at = datetime.now(UTC)
    session.commit()


def authenticate_secret(session: Session, secret: str) -> LearnerAgentCredential:
    """Accept a live secret. A browser JWT and a revoked secret both fail."""
    presented = secret.strip()
    if not presented.startswith(_SECRET_PREFIX):
        raise LearnerAgentCredentialRejected()
    row = session.scalar(
        select(LearnerAgentCredential).where(
            LearnerAgentCredential.secret_hash == _hash(presented),
            LearnerAgentCredential.revoked_at.is_(None),
        ),
    )
    if row is None:
        raise LearnerAgentCredentialRejected()
    return row


def learner_external_id(session: Session, secret: str) -> str:
    """The Email identity that owns this live Learner agent credential."""
    row = authenticate_secret(session, secret)
    user = session.get(User, row.user_id)
    if user is None or not user.external_id:
        raise LearnerAgentCredentialRejected()
    return user.external_id
