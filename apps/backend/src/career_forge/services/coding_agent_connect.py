"""Open a Coding agent connect. The claim stays with the agent that opened it."""

from __future__ import annotations

import base64
import hashlib
import secrets
import uuid
from datetime import UTC, datetime

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.x25519 import (
    X25519PrivateKey,
    X25519PublicKey,
)
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.coding_agent_connect import CodingAgentConnect
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.user import User
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import BadRequestError, GoneError, NotFoundError
from career_forge.services.learner_agent_credential import (
    LearnerAgentCredentialRejected,
    grant_credential,
)

_NAME_REQUIRED = "Name the credential"
_CLAIM_PREFIX = "cfvisit_"
_START_AGAIN = "Start the Coding agent connect again."
_PUB = "pub."
_BOX = "box."
_SEAL_INFO = b"career-forge-connect-secret"


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _claim_private(claim: str) -> X25519PrivateKey:
    seed = hashlib.sha256(b"career-forge-connect-claim\n" + claim.encode("utf-8")).digest()
    return X25519PrivateKey.from_private_bytes(seed)


def _public_envelope(claim: str) -> str:
    """A public key only the opener's claim can match. Not the credential secret."""
    raw = _claim_private(claim).public_key().public_bytes_raw()
    return _PUB + base64.urlsafe_b64encode(raw).decode("ascii")


def _seal_key(shared: bytes) -> bytes:
    return HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=None,
        info=_SEAL_INFO,
    ).derive(shared)


def _seal(secret: str, envelope: str | None) -> str:
    """Encrypt the secret to the opener. The column keeps the box, not the secret."""
    if not envelope or not envelope.startswith(_PUB):
        raise GoneError(_START_AGAIN)
    public = X25519PublicKey.from_public_bytes(
        base64.urlsafe_b64decode(envelope[len(_PUB) :]),
    )
    ephemeral = X25519PrivateKey.generate()
    nonce = secrets.token_bytes(12)
    ciphertext = AESGCM(_seal_key(ephemeral.exchange(public))).encrypt(
        nonce,
        secret.encode("utf-8"),
        None,
    )
    blob = ephemeral.public_key().public_bytes_raw() + nonce + ciphertext
    return _BOX + base64.urlsafe_b64encode(blob).decode("ascii")


def _open_box(stored: str, claim: str) -> str:
    if not stored.startswith(_BOX):
        raise LearnerAgentCredentialRejected()
    try:
        blob = base64.urlsafe_b64decode(stored[len(_BOX) :])
        public = X25519PublicKey.from_public_bytes(blob[:32])
        nonce, ciphertext = blob[32:44], blob[44:]
        return (
            AESGCM(_seal_key(_claim_private(claim).exchange(public)))
            .decrypt(nonce, ciphertext, None)
            .decode("utf-8")
        )
    except (InvalidTag, ValueError):
        raise LearnerAgentCredentialRejected() from None


def _clean_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned or len(cleaned) > 80:
        raise BadRequestError(_NAME_REQUIRED)
    return cleaned


def open_visit(session: Session, *, name: str) -> tuple[CodingAgentConnect, str]:
    """Record a visit under the name the Coding agent claims. Return the claim once."""
    claim = _CLAIM_PREFIX + secrets.token_urlsafe(32)
    row = CodingAgentConnect(
        name=_clean_name(name),
        claim_hash=_hash(claim),
        pending_secret=_public_envelope(claim),
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return row, claim


def _email_user(session: Session, external_id: str) -> User:
    user = get_by_external_id(session, external_id)
    if user is None or not user.email:
        raise BadRequestError("Email identity required")
    return user


def name_already_granted(session: Session, *, user: User, name: str) -> bool:
    """A live Learner agent credential already uses this claimed name."""
    existing = session.scalar(
        select(LearnerAgentCredential.id)
        .where(
            LearnerAgentCredential.user_id == user.id,
            LearnerAgentCredential.name == name,
            LearnerAgentCredential.revoked_at.is_(None),
        )
        .limit(1),
    )
    return existing is not None


def _note_browser(session: Session, row: CodingAgentConnect, browser: str | None) -> None:
    """The first browser to open the visit owns it. Another device grants nothing."""
    if row.ended_at is not None and row.credential_id is None:
        raise GoneError(_START_AGAIN)
    if not browser or row.credential_id is not None:
        return
    digest = _hash(browser)
    if row.browser_hash is None:
        row.browser_hash = digest
        session.commit()
        return
    if row.browser_hash != digest:
        row.ended_at = datetime.now(UTC)
        session.commit()
        raise GoneError(_START_AGAIN)


def read_visit(
    session: Session,
    *,
    external_id: str,
    visit_id: uuid.UUID,
    browser: str | None = None,
) -> tuple[CodingAgentConnect, str, bool]:
    """The visit as the signed-in Email identity sees it: claimed name and her email."""
    user = _email_user(session, external_id)
    row = session.get(CodingAgentConnect, visit_id)
    if row is None:
        raise NotFoundError("Coding agent connect not found")
    _note_browser(session, row, browser)
    return row, user.email, name_already_granted(session, user=user, name=row.name)


def _end_unowned_allow(session: Session, row: CodingAgentConnect) -> None:
    """Allow with no browser is not the browser that opened the visit."""
    if row.ended_at is None:
        row.ended_at = datetime.now(UTC)
        session.commit()
    raise GoneError(_START_AGAIN)


def allow_visit(
    session: Session,
    *,
    external_id: str,
    visit_id: uuid.UUID,
    browser: str | None = None,
) -> tuple[str, str]:
    """Grant the credential to this Email identity. The secret stays off this response."""
    user = _email_user(session, external_id)
    row = session.get(CodingAgentConnect, visit_id)
    if row is None:
        raise NotFoundError("Coding agent connect not found")
    if row.credential_id is None and not browser:
        _end_unowned_allow(session, row)
    _note_browser(session, row, browser)
    if row.credential_id is None:
        envelope = row.pending_secret
        credential, secret = grant_credential(session, user=user, name=row.name)
        row.credential_id = credential.id
        row.pending_secret = _seal(secret, envelope)
        session.commit()
    return row.name, user.email


def _end_open_visit(
    session: Session,
    *,
    external_id: str,
    visit_id: uuid.UUID,
) -> tuple[str, str]:
    """Close a visit that has not granted. The Coding agent has to start again."""
    user = _email_user(session, external_id)
    row = session.get(CodingAgentConnect, visit_id)
    if row is None:
        raise NotFoundError("Coding agent connect not found")
    if row.ended_at is not None and row.credential_id is None:
        raise GoneError(_START_AGAIN)
    if row.credential_id is None:
        row.ended_at = datetime.now(UTC)
        session.commit()
    return row.name, user.email


def refuse_visit(
    session: Session,
    *,
    external_id: str,
    visit_id: uuid.UUID,
) -> tuple[str, str]:
    """She refused. Nothing is granted."""
    return _end_open_visit(session, external_id=external_id, visit_id=visit_id)


def leave_visit(
    session: Session,
    *,
    external_id: str,
    visit_id: uuid.UUID,
) -> tuple[str, str]:
    """She left the visit. Nothing is granted."""
    return _end_open_visit(session, external_id=external_id, visit_id=visit_id)


def collect_secret(
    session: Session,
    *,
    visit_id: uuid.UUID,
    claim: str,
) -> tuple[uuid.UUID, str, str]:
    """Hand the secret to the claim that opened the visit, then forget the copy."""
    row = session.get(CodingAgentConnect, visit_id)
    presented = claim.strip()
    if row is None or not presented or row.claim_hash != _hash(presented):
        raise LearnerAgentCredentialRejected()
    if row.ended_at is not None and row.credential_id is None:
        raise GoneError(_START_AGAIN)
    if row.credential_id is None or not row.pending_secret:
        raise LearnerAgentCredentialRejected()
    secret = _open_box(row.pending_secret, presented)
    credential_id = row.credential_id
    name = row.name
    row.pending_secret = None
    session.commit()
    return credential_id, name, secret
