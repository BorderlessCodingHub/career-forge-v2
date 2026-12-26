"""Learner agent credentials — create, list, and revoke.

Seams: the email-session routes and the secret on MCP.
The create response is the only one that returns the secret.
Sign out does not revoke it.
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings
from career_forge.db.models.email_otp import AGENT_OTP_PROVIDER, EmailOtp
from career_forge.db.models.learner_agent_access import LearnerAgentAccess
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from tests.coding_agent_access import grant_coding_agent, mcp_tool
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services.career_forge_password import hash_password


@pytest.fixture(autouse=True)
def _clear_credentials() -> None:
    yield
    with SessionLocal() as session:
        session.execute(delete(LearnerAgentAccess))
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
    access, _refresh, credential_id = grant_coding_agent(raw_client, token, name=body["name"])
    return {"id": credential_id, "name": body["name"], "secret": access}


def test_the_signed_in_page_receives_the_secret_once(raw_client: TestClient) -> None:
    token = _learner("user-agent-session", email="ana-session@example.com", password="correct-horse")
    created = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "  Cursor  "},
    )
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["name"] == "Cursor"
    assert body["secret"].startswith("cfag_")
    assert "password" not in body

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200
    assert [item["name"] for item in listed.json()["credentials"]] == ["Cursor"]
    assert all("secret" not in item for item in listed.json()["credentials"])
    assert body["secret"] not in listed.text

    again = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Cursor"},
    )
    assert again.status_code == 200, again.text
    assert again.json()["secret"] != body["secret"]
    assert again.json()["id"] != body["id"]

    blank = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "   "},
    )
    assert blank.status_code == 400
    assert "cfag_" not in blank.text
    too_long = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "c" * 81},
    )
    assert too_long.status_code == 400

    first = mcp_tool(raw_client, body["secret"], "list_roadmaps")
    second = mcp_tool(raw_client, body["secret"], "list_roadmaps")
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json() == {"roadmaps": []}
    assert second.json() == {"roadmaps": []}


def test_the_credential_list_names_it_and_hides_the_secret(raw_client: TestClient) -> None:
    token = _learner("user-agent-password", email="ana-password@example.com", password="correct-horse")
    created = _create(raw_client, token, name="Cursor")
    secret = created["secret"]
    assert not secret.startswith("cfag_")
    assert created["name"] == "Cursor"

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200
    credentials = listed.json()["credentials"]
    assert [item["name"] for item in credentials] == ["Cursor"]
    assert all("secret" not in item for item in credentials)
    assert secret not in listed.text

    again = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert secret not in again.text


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

    revoked = mcp_tool(raw_client, first["secret"], "list_roadmaps")
    assert revoked.status_code == 401
    live = mcp_tool(raw_client, second["secret"], "list_roadmaps")
    assert live.status_code == 200
    assert live.json() == {"roadmaps": []}

    session = raw_client.get("/me/profile", headers=_auth(second["secret"]))
    assert session.status_code == 401


def test_revoke_all_clears_only_the_signed_in_learners_permissions(
    raw_client: TestClient,
) -> None:
    owner = _learner("revoke-owner", email="owner-revoke@example.com", password=None)
    other = _learner("revoke-other", email="other-revoke@example.com", password=None)
    with SessionLocal() as session:
        for account, label in (
            ("revoke-owner", "Laptop"),
            ("revoke-owner", "Desktop"),
            ("revoke-other", "Laptop"),
        ):
            session.add(
                LearnerAgentCredential(
                    user_id=ensure_user(session, account).id,
                    name=label,
                    secret_hash=f"fixture-{account}-{label}",
                )
            )
        session.commit()

    path = "/me/agent-credentials"
    assert raw_client.delete(path).status_code == 401
    raw_client.cookies.set("cf_email_session", owner)
    assert raw_client.delete(path, headers={"Origin": "https://foreign.example"}).status_code == 403
    assert len(raw_client.get(path).json()["credentials"]) == 2
    response = raw_client.delete(path, headers={"Origin": settings.cors_origin_list[0]})
    assert response.status_code == 204
    assert raw_client.get(path).json() == {"credentials": []}
    raw_client.cookies.clear()
    assert raw_client.delete(path, headers=_auth(owner)).status_code == 204
    remaining = raw_client.get(path, headers=_auth(other)).json()["credentials"]
    assert [item["name"] for item in remaining] == ["Laptop"]


def test_browser_jwt_is_not_a_learner_agent_credential(raw_client: TestClient) -> None:
    token = _learner("user-agent-jwt", email="ana-jwt@example.com", password="correct-horse")
    res = mcp_tool(raw_client, token, "list_roadmaps")
    assert res.status_code == 401


def test_sign_out_leaves_the_credential_in_place(raw_client: TestClient) -> None:
    token = _learner("user-agent-signout", email="ana-signout@example.com", password="correct-horse")
    created = _create(raw_client, token, name="Cursor", password="correct-horse")
    signed_out = raw_client.post("/auth/sign-out", headers=_auth(token))
    assert signed_out.status_code == 204

    reuse = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert reuse.status_code == 401

    still = mcp_tool(raw_client, created["secret"], "list_roadmaps")
    assert still.status_code == 200
    assert still.json() == {"roadmaps": []}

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
