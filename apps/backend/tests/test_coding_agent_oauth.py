"""Coding agent OAuth handoff (ADR-011 amendment 2026-12-06).

Seam: public HTTP. Allow returns the browser to the client. The credential
exists when that client finishes the code exchange. The browser body has no secret.
"""

from __future__ import annotations

import base64
import hashlib
import secrets
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings
from career_forge.db.models.learner_agent_access import LearnerAgentAccess
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.oauth_authorization import OAuthAuthorization
from career_forge.db.models.oauth_client import OAuthClient
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services.career_forge_password import hash_password
from tests.coding_agent_access import grant_coding_agent, mcp_tool


@pytest.fixture(autouse=True)
def _clear_oauth() -> None:
    yield
    with SessionLocal() as session:
        session.execute(delete(LearnerAgentAccess))
        session.execute(delete(OAuthAuthorization))
        session.execute(delete(OAuthClient))
        session.execute(delete(LearnerAgentCredential))
        session.commit()


def _learner(external_id: str, *, email: str) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        user.email = email
        user.email_confirmed_at = datetime.now(UTC)
        user.password_hash = hash_password("unused")
        session.commit()
    return get_auth_provider().mint_email(external_id)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def test_allow_returns_the_browser_to_the_client_and_the_exchange_creates_one_credential(
    raw_client: TestClient,
) -> None:
    token = _learner("user-oauth-allow", email="ana-oauth@example.com")
    registered = raw_client.post(
        "/oauth/register",
        json={
            "client_name": "Cursor",
            "redirect_uris": ["http://127.0.0.1:33418/callback"],
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "token_endpoint_auth_method": "none",
        },
    )
    assert registered.status_code == 201, registered.text
    client_id = registered.json()["client_id"]
    assert registered.json()["client_name"] == "Cursor"
    assert "client_secret" not in registered.json()
    assert "cfag_" not in registered.text

    verifier, challenge = _pkce()
    opened = raw_client.get(
        "/oauth/authorize",
        params={
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": "http://127.0.0.1:33418/callback",
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": "state-1",
        },
        headers=_auth(token),
    )
    assert opened.status_code == 200, opened.text
    visit = opened.json()
    assert visit["name"] == "Cursor"
    assert visit["email"] == "ana-oauth@example.com"
    assert visit["adding_another"] is False
    assert "secret" not in visit
    assert "code" not in visit

    allowed = raw_client.post(
        f"/oauth/authorize/{visit['id']}/allow",
        headers=_auth(token),
    )
    assert allowed.status_code == 200, allowed.text
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    redirect = urlsplit(allowed.json()["redirect_to"])
    assert redirect.scheme == "http"
    assert redirect.netloc == "127.0.0.1:33418"
    assert redirect.path == "/callback"
    query = parse_qs(redirect.query)
    assert query["state"] == ["state-1"]
    code = query["code"][0]
    assert code

    before = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert before.status_code == 200, before.text
    assert before.json()["credentials"] == []

    exchanged = raw_client.post(
        "/oauth/token",
        data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": "http://127.0.0.1:33418/callback",
            "client_id": client_id,
            "code_verifier": verifier,
        },
    )
    assert exchanged.status_code == 200, exchanged.text
    body = exchanged.json()
    assert body["token_type"] == "Bearer"
    assert body["expires_in"] == 3600
    assert body["access_token"]
    assert body["refresh_token"]
    assert not body["refresh_token"].startswith("cfag_")
    assert "cfag_" not in exchanged.text

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    rows = listed.json()["credentials"]
    assert len(rows) == 1
    assert rows[0]["name"] == "Cursor"
    assert body["access_token"] not in listed.text
    assert body["refresh_token"] not in listed.text


def _registered_visit(raw_client: TestClient, token: str, *, name: str = "Cursor") -> str:
    registered = raw_client.post(
        "/oauth/register",
        json={
            "client_name": name,
            "redirect_uris": ["http://127.0.0.1:33418/callback"],
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "token_endpoint_auth_method": "none",
        },
    )
    assert registered.status_code == 201, registered.text
    _verifier, challenge = _pkce()
    opened = raw_client.get(
        "/oauth/authorize",
        params={
            "response_type": "code",
            "client_id": registered.json()["client_id"],
            "redirect_uri": "http://127.0.0.1:33418/callback",
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": "state-1",
        },
        headers=_auth(token),
    )
    assert opened.status_code == 200, opened.text
    return opened.json()["id"]


def test_revoking_all_ends_a_code_the_client_has_not_exchanged(raw_client: TestClient) -> None:
    token = _learner("user-oauth-revoke-all", email="ana-revoke-all@example.com")
    redirect_uri = "http://127.0.0.1:33418/callback"
    client_id = raw_client.post(
        "/oauth/register",
        json={
            "client_name": "Cursor",
            "redirect_uris": [redirect_uri],
            "token_endpoint_auth_method": "none",
        },
    ).json()["client_id"]
    verifier, challenge = _pkce()
    visit = raw_client.get(
        "/oauth/authorize",
        params={
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": "state-1",
        },
        headers=_auth(token),
    ).json()
    allowed = raw_client.post(f"/oauth/authorize/{visit['id']}/allow", headers=_auth(token))
    code = parse_qs(urlsplit(allowed.json()["redirect_to"]).query)["code"][0]

    assert raw_client.delete("/me/agent-credentials", headers=_auth(token)).status_code == 204
    exchanged = raw_client.post(
        "/oauth/token",
        data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirect_uri,
            "client_id": client_id,
            "code_verifier": verifier,
        },
    )
    assert exchanged.status_code == 400
    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.json() == {"credentials": []}


def test_refusing_the_visit_grants_nothing(raw_client: TestClient) -> None:
    token = _learner("user-oauth-refuse", email="ana-oauth-refuse@example.com")
    visit_id = _registered_visit(raw_client, token)
    refused = raw_client.post(
        f"/oauth/authorize/{visit_id}/refuse",
        headers=_auth(token),
    )
    assert refused.status_code == 200, refused.text
    assert "secret" not in refused.text
    assert "cfag_" not in refused.text
    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert listed.json()["credentials"] == []


def test_refresh_keeps_one_credential_and_revoke_kills_the_next_call(
    raw_client: TestClient,
) -> None:
    token = _learner("user-oauth-refresh", email="ana-oauth-refresh@example.com")
    access, refresh, credential_id = grant_coding_agent(raw_client, token)
    refreshed = raw_client.post(
        "/oauth/token",
        data={"grant_type": "refresh_token", "refresh_token": refresh},
    )
    assert refreshed.status_code == 200, refreshed.text
    body = refreshed.json()
    assert body["expires_in"] == 3600
    assert body["access_token"] != access
    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert [item["id"] for item in listed.json()["credentials"]] == [credential_id]

    assert mcp_tool(raw_client, body["access_token"], "list_roadmaps").status_code == 200
    gone = raw_client.delete(f"/me/agent-credentials/{credential_id}", headers=_auth(token))
    assert gone.status_code == 204, gone.text
    assert mcp_tool(raw_client, body["access_token"], "list_roadmaps").status_code == 401
    denied = raw_client.post(
        "/oauth/token",
        data={"grant_type": "refresh_token", "refresh_token": body["refresh_token"]},
    )
    assert denied.status_code == 400, denied.text


def test_leaving_the_visit_grants_nothing(raw_client: TestClient) -> None:
    token = _learner("user-oauth-leave", email="ana-oauth-leave@example.com")
    visit_id = _registered_visit(raw_client, token)
    left = raw_client.post(
        f"/oauth/authorize/{visit_id}/leave",
        headers=_auth(token),
    )
    assert left.status_code == 200, left.text
    assert "cfag_" not in left.text
    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert listed.json()["credentials"] == []


def test_discovery_names_the_site_and_the_old_door_is_gone(raw_client: TestClient) -> None:
    base = settings.frontend_url.rstrip("/")
    server = raw_client.get("/.well-known/oauth-authorization-server")
    assert server.status_code == 200, server.text
    body = server.json()
    assert body["authorization_endpoint"] == f"{base}/coding-agent/connect"
    assert body["token_endpoint"] == f"{base}/oauth/token"
    assert body["registration_endpoint"] == f"{base}/oauth/register"
    assert body["code_challenge_methods_supported"] == ["S256"]
    assert body["token_endpoint_auth_methods_supported"] == ["none"]
    assert "client_secret" not in server.text

    resource = raw_client.get("/.well-known/oauth-protected-resource")
    assert resource.status_code == 200, resource.text
    assert resource.json()["resource"] == f"{base}/mcp"
    assert resource.json()["authorization_servers"] == [base]

    missing = raw_client.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": "initialize"},
    )
    assert missing.status_code == 401, missing.text
    assert "www-authenticate" not in missing.headers
    assert ".well-known" not in missing.text

    token = _learner("user-oauth-gone", email="ana-oauth-gone@example.com")
    gone = raw_client.post("/agent/connect", json={"name": "Cursor"}, headers=_auth(token))
    assert gone.status_code == 404
    roadmaps = raw_client.get("/agent/roadmaps", headers=_auth(token))
    assert roadmaps.status_code == 404
    checklist = raw_client.patch(
        "/agent/roadmap/nodes/node-1/checklist",
        json={"item_type": "task", "item_id": "task-1", "done": True},
        headers=_auth(token),
    )
    assert checklist.status_code == 404
