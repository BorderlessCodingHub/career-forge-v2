"""Coding agent connect — the visit a Coding agent opens (ADR-011 amendment).

Seam: public HTTP. The Coding agent claims a name and receives a visit that
does not carry the claim it keeps.
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.auth.providers import get_auth_provider
from career_forge.db.models.coding_agent_connect import CodingAgentConnect
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services.career_forge_password import hash_password


@pytest.fixture(autouse=True)
def _clear_connects() -> None:
    yield
    with SessionLocal() as session:
        session.execute(delete(CodingAgentConnect))
        session.execute(delete(LearnerAgentCredential))
        session.commit()


def test_a_coding_agent_opens_a_visit_under_a_name_it_claims(raw_client: TestClient) -> None:
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    assert body["name"] == "Cursor"
    assert body["visit_path"] == f"/coding-agent/connect/{body['id']}"
    assert body["claim"]
    assert body["claim"] not in body["visit_path"]
    assert "secret" not in body
    assert "cfag_" not in opened.text


def _learner(external_id: str, *, email: str, password: str | None = None) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        user.email = email
        user.email_confirmed_at = datetime.now(UTC)
        user.password_hash = hash_password(password) if password else None
        session.commit()
    return get_auth_provider().mint_email(external_id)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_a_learner_with_email_identity_sees_her_email_on_the_visit(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-email", email="ana-connect@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    visit_id = opened.json()["id"]

    seen = raw_client.get(f"/me/agent-connects/{visit_id}", headers=_auth(token))
    assert seen.status_code == 200, seen.text
    assert seen.json() == {
        "id": visit_id,
        "name": "Cursor",
        "email": "ana-connect@example.com",
    }
    assert opened.json()["claim"] not in seen.text
    assert "cfag_" not in seen.text


def test_allow_ends_on_a_confirmation_that_names_the_agent_and_the_email(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-allow", email="ana-allow@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()

    allowed = raw_client.post(
        f"/me/agent-connects/{body['id']}/allow",
        headers=_auth(token),
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json() == {"name": "Cursor", "email": "ana-allow@example.com"}
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    assert body["claim"] not in allowed.text


def test_the_secret_is_delivered_only_to_the_coding_agent_that_opened_the_visit(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-secret", email="ana-secret@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    allowed = raw_client.post(
        f"/me/agent-connects/{body['id']}/allow",
        headers=_auth(token),
    )
    assert allowed.status_code == 200, allowed.text
    assert "cfag_" not in allowed.text

    other = raw_client.post("/agent/connect", json={"name": "Someone else"})
    assert other.status_code == 200, other.text
    stolen = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(other.json()["claim"]),
    )
    assert stolen.status_code == 401
    assert "cfag_" not in stolen.text

    collected = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 200, collected.text
    secret = collected.json()["secret"]
    assert secret.startswith("cfag_")
    assert collected.json()["name"] == "Cursor"
    assert secret not in allowed.text

    identity = raw_client.get("/agent/credential", headers=_auth(secret))
    assert identity.status_code == 200, identity.text
    assert identity.json()["name"] == "Cursor"


def test_a_copied_access_jwt_cannot_collect_the_secret(raw_client: TestClient) -> None:
    token = _learner(
        "user-connect-copied-jwt",
        email="ana-copied@example.com",
        password="correct-horse",
    )
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    allowed = raw_client.post(
        f"/me/agent-connects/{body['id']}/allow",
        headers=_auth(token),
    )
    assert allowed.status_code == 200, allowed.text

    polled = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(token),
    )
    assert polled.status_code == 401
    assert "cfag_" not in polled.text

    created = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Cursor", "password": "correct-horse"},
    )
    assert created.status_code != 200
    assert "cfag_" not in created.text

    coded = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Again", "code": "445566"},
    )
    assert coded.status_code != 200
    assert "cfag_" not in coded.text

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert [item["name"] for item in listed.json()["credentials"]] == ["Cursor"]
    assert "secret" not in listed.text
    assert "cfag_" not in listed.text

    collected = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 200, collected.text
    assert collected.json()["secret"].startswith("cfag_")
    assert collected.json()["secret"] not in polled.text
    assert collected.json()["secret"] not in created.text
    assert collected.json()["secret"] not in coded.text
