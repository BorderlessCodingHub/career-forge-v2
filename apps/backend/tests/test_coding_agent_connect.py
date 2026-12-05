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
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal


@pytest.fixture(autouse=True)
def _clear_connects() -> None:
    yield
    with SessionLocal() as session:
        session.execute(delete(CodingAgentConnect))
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


def _learner(external_id: str, *, email: str) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        user.email = email
        user.email_confirmed_at = datetime.now(UTC)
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
