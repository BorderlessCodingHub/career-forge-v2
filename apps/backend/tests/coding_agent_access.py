"""Grant a Coding agent access token through the OAuth handoff."""

from __future__ import annotations

import base64
import hashlib
import secrets
from urllib.parse import parse_qs, urlsplit

from fastapi.testclient import TestClient


class ToolResult:
    def __init__(self, status_code: int, payload: object, text: str) -> None:
        self.status_code = status_code
        self._payload = payload
        self.text = text

    def json(self) -> object:
        return self._payload


def _pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def grant_coding_agent(
    raw_client: TestClient,
    learner_token: str,
    *,
    name: str = "Cursor",
) -> tuple[str, str, str]:
    """Return the access token, the refresh token, and the credential id."""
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
    verifier, challenge = _pkce()
    headers = {"Authorization": f"Bearer {learner_token}"}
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
        headers=headers,
    )
    assert opened.status_code == 200, opened.text
    allowed = raw_client.post(
        f"/oauth/authorize/{opened.json()['id']}/allow",
        headers=headers,
    )
    assert allowed.status_code == 200, allowed.text
    code = parse_qs(urlsplit(allowed.json()["redirect_to"]).query)["code"][0]
    exchanged = raw_client.post(
        "/oauth/token",
        data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": "http://127.0.0.1:33418/callback",
            "client_id": registered.json()["client_id"],
            "code_verifier": verifier,
        },
    )
    assert exchanged.status_code == 200, exchanged.text
    listed = raw_client.get("/me/agent-credentials", headers=headers)
    assert listed.status_code == 200, listed.text
    rows = [item for item in listed.json()["credentials"] if item["name"] == name]
    assert rows
    body = exchanged.json()
    return body["access_token"], body["refresh_token"], rows[-1]["id"]


def mcp_tool(
    raw_client: TestClient,
    access_token: str,
    name: str,
    arguments: dict[str, object] | None = None,
) -> ToolResult:
    response = raw_client.post(
        "/mcp",
        headers={"Authorization": f"Bearer {access_token}", "Accept": "application/json"},
        json={
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": name, "arguments": arguments or {}},
        },
    )
    if response.status_code != 200:
        payload: object = {}
        try:
            payload = response.json()
        except Exception:
            payload = {}
        return ToolResult(response.status_code, payload, response.text)
    result = response.json()["result"]
    if result.get("isError"):
        return ToolResult(200, result, response.text)
    return ToolResult(200, result["structuredContent"], response.text)


def on_active(raw_client: TestClient, access_token: str) -> dict[str, object]:
    """The Roadmap a tick is for: the one the agent has just read."""
    read = mcp_tool(raw_client, access_token, "read_roadmap").json()
    return {"roadmap_id": read.get("roadmap_id") or "none"}
