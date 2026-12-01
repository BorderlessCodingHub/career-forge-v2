"""Learner agent credentials — create, list, revoke (LABS01-234).

Seams: the email-session routes and the credential bearer on GET /agent/credential.
The browser access JWT is not that credential. Sign out does not revoke it.
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings
from career_forge.db.models.email_otp import AGENT_OTP_PROVIDER, EmailOtp
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services import learner_agent_credential as credential_service
from career_forge.services.career_forge_password import hash_password


@pytest.fixture(autouse=True)
def _clear_credentials() -> None:
    yield
    with SessionLocal() as session:
        session.execute(delete(LearnerAgentCredential))
        session.execute(delete(EmailOtp).where(EmailOtp.provider == AGENT_OTP_PROVIDER))
        session.commit()


def _learner(external_id: str, *, email: str, password: str | None) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        user.email = email
        user.email_confirmed_at = datetime.now(UTC)
        user.password_hash = hash_password(password) if password else None
        session.commit()
    return get_auth_provider().mint_email(external_id)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _create(raw_client: TestClient, token: str, **body: str) -> dict[str, str]:
    res = raw_client.post("/me/agent-credentials", headers=_auth(token), json=body)
    assert res.status_code == 200, res.text
    return res.json()


def test_open_session_is_not_enough_to_create_a_credential(raw_client: TestClient) -> None:
    token = _learner("user-agent-session", email="ana-session@example.com", password="correct-horse")
    res = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Cursor"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "Send a Career Forge password or an email code"
    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200
    assert listed.json()["credentials"] == []


def test_password_proof_shows_the_secret_once(raw_client: TestClient) -> None:
    token = _learner("user-agent-password", email="ana-password@example.com", password="correct-horse")
    created = _create(raw_client, token, name="Cursor", password="correct-horse")
    secret = created["secret"]
    assert secret.startswith("cfag_")
    assert created["name"] == "Cursor"

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200
    credentials = listed.json()["credentials"]
    assert [item["name"] for item in credentials] == ["Cursor"]
    assert all("secret" not in item for item in credentials)
    assert secret not in listed.text

    again = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert secret not in again.text


def test_wrong_password_does_not_create_a_credential(raw_client: TestClient) -> None:
    token = _learner("user-agent-wrong", email="ana-wrong@example.com", password="correct-horse")
    res = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Cursor", "password": "nope"},
    )
    assert res.status_code == 401
    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.json()["credentials"] == []


def test_otp_proof_works_when_sign_in_otp_is_gone(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "identity_method", "borderless_password")
    monkeypatch.setattr(credential_service, "_generate_code", lambda: "445566")
    token = _learner("user-agent-otp", email="ana-otp@example.com", password=None)
    sent = raw_client.post("/me/agent-credentials/otp", headers=_auth(token))
    assert sent.status_code == 200
    created = _create(raw_client, token, name="Claude Code", code="445566")
    assert created["secret"].startswith("cfag_")
    reused = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Again", "code": "445566"},
    )
    assert reused.status_code == 400
    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert [item["name"] for item in listed.json()["credentials"]] == ["Claude Code"]


def test_revoke_one_leaves_the_other_and_stops_authentication(
    raw_client: TestClient,
) -> None:
    token = _learner("user-agent-revoke", email="ana-revoke@example.com", password="correct-horse")
    first = _create(raw_client, token, name="Laptop", password="correct-horse")
    second = _create(raw_client, token, name="Desktop", password="correct-horse")

    gone = raw_client.delete(
        f"/me/agent-credentials/{first['id']}",
        headers=_auth(token),
    )
    assert gone.status_code == 204

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert [item["name"] for item in listed.json()["credentials"]] == ["Desktop"]
    assert first["secret"] not in listed.text
    assert second["secret"] not in listed.text

    revoked = raw_client.get("/agent/credential", headers=_auth(first["secret"]))
    assert revoked.status_code == 401
    live = raw_client.get("/agent/credential", headers=_auth(second["secret"]))
    assert live.status_code == 200
    assert live.json() == {"id": second["id"], "name": "Desktop"}

    session = raw_client.get("/me/profile", headers=_auth(second["secret"]))
    assert session.status_code == 401


def test_browser_jwt_is_not_a_learner_agent_credential(raw_client: TestClient) -> None:
    token = _learner("user-agent-jwt", email="ana-jwt@example.com", password="correct-horse")
    res = raw_client.get("/agent/credential", headers=_auth(token))
    assert res.status_code == 401


def test_sign_out_leaves_the_credential_in_place(raw_client: TestClient) -> None:
    token = _learner("user-agent-signout", email="ana-signout@example.com", password="correct-horse")
    created = _create(raw_client, token, name="Cursor", password="correct-horse")
    signed_out = raw_client.post("/auth/sign-out", headers=_auth(token))
    assert signed_out.status_code == 204

    reuse = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert reuse.status_code == 401

    still = raw_client.get("/agent/credential", headers=_auth(created["secret"]))
    assert still.status_code == 200
    assert still.json()["name"] == "Cursor"

    fresh = _learner("user-agent-signout", email="ana-signout@example.com", password="correct-horse")
    listed = raw_client.get("/me/agent-credentials", headers=_auth(fresh))
    assert [item["name"] for item in listed.json()["credentials"]] == ["Cursor"]


def test_anonymous_session_cannot_create_a_credential(raw_client: TestClient) -> None:
    with SessionLocal() as session:
        ensure_user(session, "user-agent-anon")
        session.commit()
    token = get_auth_provider().mint_anonymous("user-agent-anon")
    res = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Cursor", "password": "correct-horse"},
    )
    assert res.status_code == 403
