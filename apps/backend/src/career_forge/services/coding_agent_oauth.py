"""OAuth handoff for a Coding agent. The credential exists when the client exchanges the code."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.learner_agent_access import LearnerAgentAccess
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.oauth_authorization import OAuthAuthorization
from career_forge.db.models.oauth_client import OAuthClient
from career_forge.db.models.user import User
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import BadRequestError, NotFoundError
from career_forge.services.account_lock import lock_active_account
from career_forge.services.coding_agent_connect import name_already_granted
from career_forge.services.learner_agent_credential import LearnerAgentCredentialRejected

_ACCESS_TTL = timedelta(hours=1)
_CODE_TTL = timedelta(minutes=10)
_START_AGAIN = "Start the Coding agent connect again."


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _challenge_matches(verifier: str, expected: str) -> bool:
    actual = _challenge(verifier)
    if len(actual) != len(expected):
        return False
    return hmac.compare_digest(actual, expected)


def _challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _clean_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned or len(cleaned) > 80:
        raise BadRequestError("Name the Coding agent")
    return cleaned


def _email_user(session: Session, external_id: str) -> User:
    user = get_by_external_id(session, external_id)
    if user is None or not user.email:
        raise BadRequestError("Email identity required")
    return user


def register_client(
    session: Session,
    *,
    client_name: str,
    redirect_uris: list[str],
    token_endpoint_auth_method: str,
) -> OAuthClient:
    """Register a public client. The response never includes a client secret."""
    if token_endpoint_auth_method != "none":
        raise BadRequestError("This client keeps no secret")
    uris = [uri.strip() for uri in redirect_uris if uri.strip()]
    if not uris:
        raise BadRequestError("A redirect URI is required")
    row = OAuthClient(
        client_id=secrets.token_urlsafe(24),
        name=_clean_name(client_name),
        redirect_uris=json.dumps(uris),
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return row


def registered_redirects(client: OAuthClient) -> list[str]:
    loaded = json.loads(client.redirect_uris)
    if not isinstance(loaded, list):
        return []
    return [uri for uri in loaded if isinstance(uri, str)]


def open_authorization(
    session: Session,
    *,
    external_id: str,
    client_id: str,
    redirect_uri: str,
    code_challenge: str,
    code_challenge_method: str,
    state: str,
    response_type: str,
) -> tuple[OAuthAuthorization, str, str, bool]:
    """Open the Allow visit for the signed-in Email identity. No code yet."""
    if response_type != "code" or code_challenge_method != "S256":
        raise BadRequestError(_START_AGAIN)
    if not code_challenge or not state or not redirect_uri:
        raise BadRequestError(_START_AGAIN)
    user = _email_user(session, external_id)
    client = session.scalar(select(OAuthClient).where(OAuthClient.client_id == client_id))
    if client is None or redirect_uri not in registered_redirects(client):
        raise BadRequestError(_START_AGAIN)
    row = OAuthAuthorization(
        client_pk=client.id,
        user_id=user.id,
        redirect_uri=redirect_uri,
        code_challenge=code_challenge,
        state=state,
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return (
        row,
        client.name,
        user.email,
        name_already_granted(session, user=user, name=client.name),
    )


def allow_authorization(
    session: Session,
    *,
    external_id: str,
    authorization_id: uuid.UUID,
) -> str:
    """She allowed. Return the client redirect. The credential is not created yet."""
    user = _email_user(session, external_id)
    row = session.get(OAuthAuthorization, authorization_id)
    if row is None or row.user_id != user.id:
        raise NotFoundError("Coding agent connect not found")
    if row.code_hash is not None or row.consumed_at is not None:
        raise BadRequestError(_START_AGAIN)
    code = secrets.token_urlsafe(32)
    row.code_hash = _hash(code)
    row.code_expires_at = datetime.now(UTC) + _CODE_TTL
    session.commit()
    return f"{row.redirect_uri}?{urlencode({'code': code, 'state': row.state})}"


def refuse_authorization(
    session: Session,
    *,
    external_id: str,
    authorization_id: uuid.UUID,
) -> None:
    """She refused. No code is issued and no credential is created."""
    user = _email_user(session, external_id)
    row = session.get(OAuthAuthorization, authorization_id)
    if row is None or row.user_id != user.id:
        raise NotFoundError("Coding agent connect not found")
    if row.consumed_at is None:
        row.consumed_at = datetime.now(UTC)
        session.commit()


def authenticate_access(session: Session, token: str) -> tuple[LearnerAgentCredential, str]:
    """A live access token. Revoke and expiry both fail on the next call."""
    presented = token.strip()
    if not presented:
        raise LearnerAgentCredentialRejected()
    access = session.scalar(
        select(LearnerAgentAccess).where(LearnerAgentAccess.token_hash == _hash(presented)),
    )
    if access is None or access.expires_at < datetime.now(UTC):
        raise LearnerAgentCredentialRejected()
    credential = session.get(LearnerAgentCredential, access.credential_id)
    if credential is None or credential.revoked_at is not None:
        raise LearnerAgentCredentialRejected()
    user = session.get(User, credential.user_id)
    if user is None or not user.external_id:
        raise LearnerAgentCredentialRejected()
    return credential, user.external_id


def refresh_access(session: Session, refresh_token: str) -> tuple[str, str, int]:
    """A new access for the same Learner agent credential. Revoke stops this."""
    presented = refresh_token.strip()
    if not presented:
        raise BadRequestError(_START_AGAIN)
    credential = session.scalar(
        select(LearnerAgentCredential).where(
            LearnerAgentCredential.secret_hash == _hash(presented),
            LearnerAgentCredential.revoked_at.is_(None),
        ),
    )
    if credential is None:
        raise BadRequestError(_START_AGAIN)
    access = secrets.token_urlsafe(32)
    rotated = secrets.token_urlsafe(32)
    credential.secret_hash = _hash(rotated)
    session.add(
        LearnerAgentAccess(
            credential_id=credential.id,
            token_hash=_hash(access),
            expires_at=datetime.now(UTC) + _ACCESS_TTL,
        ),
    )
    session.commit()
    return access, rotated, int(_ACCESS_TTL.total_seconds())


def exchange_authorization_code(
    session: Session,
    *,
    client_id: str,
    code: str,
    redirect_uri: str,
    code_verifier: str,
) -> tuple[str, str, int]:
    """The client finished the handoff. One Learner agent credential now exists."""
    presented = code.strip()
    if not presented or not code_verifier:
        raise BadRequestError(_START_AGAIN)
    row = session.scalar(
        select(OAuthAuthorization).where(OAuthAuthorization.code_hash == _hash(presented)),
    )
    if row is None or row.consumed_at is not None:
        raise BadRequestError(_START_AGAIN)
    expires = row.code_expires_at
    if expires is None or expires < datetime.now(UTC):
        raise BadRequestError(_START_AGAIN)
    client = session.get(OAuthClient, row.client_pk)
    if (
        client is None
        or client.client_id != client_id
        or row.redirect_uri != redirect_uri
        or not _challenge_matches(code_verifier, row.code_challenge)
    ):
        raise BadRequestError(_START_AGAIN)
    refresh = secrets.token_urlsafe(32)
    access = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    lock_active_account(session, row.user_id)
    # A revoke-all or a second exchange may have spent the code while we waited.
    session.refresh(row)
    if row.consumed_at is not None:
        raise BadRequestError(_START_AGAIN)
    credential = LearnerAgentCredential(
        user_id=row.user_id,
        name=client.name,
        secret_hash=_hash(refresh),
    )
    session.add(credential)
    session.flush()
    session.add(
        LearnerAgentAccess(
            credential_id=credential.id,
            token_hash=_hash(access),
            expires_at=now + _ACCESS_TTL,
        ),
    )
    row.consumed_at = now
    session.commit()
    return access, refresh, int(_ACCESS_TTL.total_seconds())
