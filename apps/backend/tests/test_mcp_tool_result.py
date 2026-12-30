"""MCP tools/call returns a CallToolResult.

Seam: POST /mcp tools/call with a Learner agent credential.
Claude Code native tools read content. A raw payload on result looks empty.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.auth.providers import get_auth_provider
from career_forge.db.models.learner_agent_access import LearnerAgentAccess
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.schemas.common import Priority, SkillStatus, UserSkillNode
from career_forge.services.career_forge_password import hash_password
from career_forge.services.forge_persistence import persist_graph_ready
from tests.coding_agent_access import grant_coding_agent, on_active


def _learner(external_id: str, *, email: str) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        user.email = email
        user.email_confirmed_at = datetime.now(UTC)
        user.password_hash = hash_password("correct-horse")
        user.membership_label = "external"
        user.membership_entitled = False
        session.commit()
    return get_auth_provider().mint_email(external_id)


def _secret(raw_client: TestClient, external_id: str, email: str) -> str:
    token = _learner(external_id, email=email)
    access, _refresh, _credential_id = grant_coding_agent(raw_client, token)
    return access


def _clear_credentials() -> None:
    with SessionLocal() as session:
        session.execute(delete(LearnerAgentAccess))
        session.execute(delete(LearnerAgentCredential))
        session.commit()


def _node(prefix: str) -> dict:
    return UserSkillNode(
        node_id=f"{prefix}-a",
        title=f"{prefix} A",
        status=SkillStatus.RECOMENDADO,
        mastery_score=40,
        priority=Priority.HIGH,
        rationale="why this node",
        prerequisites=[],
        key_concepts=[],
        tasks=[
            {
                "id": f"{prefix}-task",
                "title": "Ship the slice",
                "outcome": "A working retrieval path",
            }
        ],
        references=[{"id": f"{prefix}-ref", "title": "Docs", "url": "https://example.com/docs"}],
    ).model_dump(mode="json")


def _call(raw_client: TestClient, secret: str, name: str, arguments: dict | None = None):
    return raw_client.post(
        "/mcp",
        headers={"Authorization": f"Bearer {secret}", "Accept": "application/json"},
        json={
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": name, "arguments": arguments or {}},
        },
    )


def _assert_success(result: dict) -> dict:
    assert "roadmaps" not in result
    assert "nodes" not in result
    assert "skill" not in result
    assert result["isError"] is False
    payload = json.loads(result["content"][0]["text"])
    assert result["content"][0]["type"] == "text"
    assert payload == result["structuredContent"]
    return payload


def test_list_roadmaps_success_is_a_call_tool_result(raw_client: TestClient) -> None:
    user = "user-mcp-envelope-list"
    secret = _secret(raw_client, user, "ana-envelope-list@example.com")
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": [_node("saved")]},
        graph_run_id="run-mcp-envelope-list",
        goal_id="agent-engineer",
    )
    try:
        response = _call(raw_client, secret, "list_roadmaps")
        assert response.status_code == 200, response.text
        result = response.json()["result"]
        payload = _assert_success(result)
        assert "Roadmap · agent-engineer" in result["content"][0]["text"]
        assert "\\u00b7" not in result["content"][0]["text"]
        assert payload["roadmaps"][0]["goal"] == "agent-engineer"
        assert payload["roadmaps"][0]["title"] == "Roadmap · agent-engineer"
        assert payload["roadmaps"][0]["active"] is True
    finally:
        _clear_credentials()


def test_the_other_acts_also_return_a_call_tool_result(raw_client: TestClient) -> None:
    user = "user-mcp-envelope-acts"
    secret = _secret(raw_client, user, "ana-envelope-acts@example.com")
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": [_node("open")]},
        graph_run_id="run-mcp-envelope-acts",
        goal_id="rag-engineer",
    )
    try:
        read = _call(raw_client, secret, "read_roadmap")
        assert read.status_code == 200, read.text
        roadmap = _assert_success(read.json()["result"])
        assert {node["node_id"] for node in roadmap["nodes"]} == {"open-a"}

        marked = _call(
            raw_client,
            secret,
            "set_checklist_item",
            {**on_active(raw_client, secret), "node_id": "open-a", "item_type": "task", "item_id": "open-task", "done": True},
        )
        assert marked.status_code == 200, marked.text
        updated = _assert_success(marked.json()["result"])
        node = next(item for item in updated["nodes"] if item["node_id"] == "open-a")
        assert node["tasks"][0]["done"] is True

        taught = _call(raw_client, secret, "teach_next_node")
        assert taught.status_code == 200, taught.text
        skill = _assert_success(taught.json()["result"])
        assert "Node id: open-a" in skill["skill"]
    finally:
        _clear_credentials()


def test_no_active_forge_lists_an_empty_success(raw_client: TestClient) -> None:
    secret = _secret(raw_client, "user-mcp-envelope-empty", "ana-envelope-empty@example.com")
    try:
        listed = _call(raw_client, secret, "list_roadmaps")
        assert listed.status_code == 200, listed.text
        payload = _assert_success(listed.json()["result"])
        assert payload == {"roadmaps": []}
    finally:
        _clear_credentials()


def _assert_tool_error(response, message: str) -> None:
    assert response.status_code == 200, response.text
    result = response.json()["result"]
    assert result["isError"] is True
    assert result["content"] == [{"type": "text", "text": message}]
    assert "structuredContent" not in result
    assert "roadmaps" not in result
    assert "nodes" not in result


def test_tool_failures_are_http_200_with_is_error(raw_client: TestClient) -> None:
    empty_secret = _secret(
        raw_client,
        "user-mcp-envelope-errors-empty",
        "ana-envelope-errors-empty@example.com",
    )
    user = "user-mcp-envelope-errors"
    secret = _secret(raw_client, user, "ana-envelope-errors@example.com")
    persist_graph_ready(
        user,
        {
            "type": "graph_ready",
            "graph": [
                _node("open"),
                UserSkillNode(
                    node_id="locked-a",
                    title="locked A",
                    status=SkillStatus.BLOQUEADO,
                    mastery_score=0,
                    priority=Priority.MEDIUM,
                    rationale="later",
                    prerequisites=["open-a"],
                    key_concepts=[],
                    tasks=[
                        {
                            "id": "locked-task",
                            "title": "Wait",
                            "outcome": "Later",
                        }
                    ],
                    references=[],
                ).model_dump(mode="json"),
            ],
        },
        graph_run_id="run-mcp-envelope-errors",
        goal_id="agent-engineer",
    )
    try:
        missing_read = _call(raw_client, empty_secret, "read_roadmap")
        _assert_tool_error(missing_read, "No active Roadmap")

        missing_check = _call(
            raw_client,
            empty_secret,
            "set_checklist_item",
            {"node_id": "open-a", "item_type": "task", "item_id": "open-task", "done": True},
        )
        _assert_tool_error(missing_check, "No active Roadmap")

        missing_teach = _call(raw_client, empty_secret, "teach_next_node")
        _assert_tool_error(missing_teach, "No active Roadmap")

        locked = _call(
            raw_client,
            secret,
            "set_checklist_item",
            {**on_active(raw_client, secret), "node_id": "locked-a", "item_type": "task", "item_id": "locked-task", "done": True},
        )
        _assert_tool_error(locked, "A locked Node is refused")

        bad_type = _call(
            raw_client,
            secret,
            "set_checklist_item",
            {**on_active(raw_client, secret), "node_id": "open-a", "item_type": "note", "item_id": "open-task", "done": True},
        )
        _assert_tool_error(bad_type, "item_type is task or reference")

        unknown_item = _call(
            raw_client,
            secret,
            "set_checklist_item",
            {**on_active(raw_client, secret), "node_id": "open-a", "item_type": "task", "item_id": "missing-task", "done": True},
        )
        _assert_tool_error(
            unknown_item,
            "Unknown task item_id missing-task for node open-a",
        )
    finally:
        _clear_credentials()


def test_unknown_tool_stays_a_json_rpc_error(raw_client: TestClient) -> None:
    secret = _secret(raw_client, "user-mcp-envelope-unknown", "ana-envelope-unknown@example.com")
    try:
        response = _call(raw_client, secret, "not_a_tool")
        assert response.status_code == 400, response.text
        body = response.json()
        assert body["error"]["code"] == -32601
        assert body["error"]["message"] == "Unknown tool"
        assert "result" not in body
    finally:
        _clear_credentials()


def test_a_missing_credential_stays_401(raw_client: TestClient) -> None:
    response = raw_client.post(
        "/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": "list_roadmaps", "arguments": {}},
        },
    )
    assert response.status_code == 401, response.text
    assert response.json() == {"error": "invalid_token"}

