"""Coding agent receives a skill for the Next Node.

Seam: MCP tool teach_next_node with a Learner agent access token.
The tool fills a fixed skill. It does not write a lesson or tick a checklist.
"""

from __future__ import annotations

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
from tests.coding_agent_access import grant_coding_agent, mcp_tool


def _learner(external_id: str, *, email: str, locale: str | None = None) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        user.email = email
        user.email_confirmed_at = datetime.now(UTC)
        user.password_hash = hash_password("correct-horse")
        user.membership_label = "external"
        user.membership_entitled = False
        user.ui_locale = locale
        session.commit()
    return get_auth_provider().mint_email(external_id)


def _clear_credentials() -> None:
    with SessionLocal() as session:
        session.execute(delete(LearnerAgentAccess))
        session.execute(delete(LearnerAgentCredential))
        session.commit()


def _node(
    node_id: str,
    *,
    status: SkillStatus,
    title: str,
    outcome: str = "",
    evidence: str = "",
    prerequisites: list[str] | None = None,
    tasks: list[dict[str, str]] | None = None,
) -> dict:
    if tasks is None:
        tasks = [
            {
                "id": f"{node_id}-task",
                "title": f"Practice {title}",
                "outcome": outcome,
                "evidence_prompt": evidence,
            },
        ]
    return UserSkillNode(
        node_id=node_id,
        title=title,
        status=status,
        mastery_score=0,
        priority=Priority.HIGH,
        rationale="why now",
        prerequisites=prerequisites or [],
        key_concepts=[],
        tasks=tasks,
        references=[{"id": f"{node_id}-ref", "title": f"{title} docs", "url": f"https://example.com/{node_id}"}],
    ).model_dump(mode="json")


def test_teach_next_node_fills_the_skill_for_the_open_node_and_leaves_ticks(
    raw_client: TestClient,
) -> None:
    user = "user-teach-next"
    token = _learner(user, email="ana-teach@example.com")
    access, _refresh, _credential_id = grant_coding_agent(raw_client, token, name="Claude Code")
    persist_graph_ready(
        user,
        {
            "type": "graph_ready",
            "graph": [
                _node(
                    "done-node",
                    status=SkillStatus.APROVADO,
                    title="Already done",
                    outcome="She already has this",
                ),
                _node(
                    "study-node",
                    status=SkillStatus.RECOMENDADO,
                    title="Retrieval",
                    outcome="A working retrieval path",
                    evidence="Show the retrieval path",
                    prerequisites=["done-node"],
                ),
                _node(
                    "later-node",
                    status=SkillStatus.BLOQUEADO,
                    title="Later",
                    outcome="A later outcome",
                    tasks=[],
                ),
            ],
        },
        graph_run_id="run-teach-next",
        goal_id="rag-engineer",
    )
    try:
        before = mcp_tool(raw_client, access, "read_roadmap")
        taught = mcp_tool(raw_client, access, "teach_next_node")
        assert taught.status_code == 200, taught.text
        skill = taught.json()["skill"]
        assert "Node id: study-node" in skill
        assert "Lesson file: study-node.md" in skill
        assert "A working retrieval path" in skill
        assert "Show the retrieval path" in skill
        assert "https://example.com/study-node" in skill
        assert "Prerequisites, already behind her: done-node" in skill
        assert "Write the lesson she reads in English." in skill
        assert "This credential is named Claude Code." in skill
        assert "Do not write an HTML lesson." in skill
        assert "Do not mark a Task or a Reference done." in skill
        assert "WebFetch" in skill
        assert "apply_patch" in skill
        assert "webfetch" in skill
        assert "She already has this" not in skill
        assert "A later outcome" not in skill

        after = mcp_tool(raw_client, access, "read_roadmap")
        assert after.json() == before.json()

        listed = raw_client.post(
            "/mcp",
            headers={"Authorization": f"Bearer {access}"},
            json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
        )
        assert listed.status_code == 200, listed.text
        names = [item["name"] for item in listed.json()["result"]["tools"]]
        assert "teach_next_node" in names
    finally:
        _clear_credentials()


def test_teach_next_node_uses_her_language(raw_client: TestClient) -> None:
    user = "user-teach-locale"
    token = _learner(user, email="ana-teach-locale@example.com", locale="pt-BR")
    access, _refresh, _credential_id = grant_coding_agent(raw_client, token)
    persist_graph_ready(
        user,
        {
            "type": "graph_ready",
            "graph": [
                _node("locale-node", status=SkillStatus.EM_ESTUDO, title="Locale", outcome="Say it"),
            ],
        },
        graph_run_id="run-teach-locale",
        goal_id="rag-engineer",
    )
    try:
        taught = mcp_tool(raw_client, access, "teach_next_node")
        assert taught.status_code == 200, taught.text
        assert "Brazilian Portuguese (português do Brasil)" in taught.json()["skill"]
    finally:
        _clear_credentials()


def test_teach_next_node_fails_without_a_next_node(raw_client: TestClient) -> None:
    user = "user-teach-empty"
    token = _learner(user, email="ana-teach-empty@example.com")
    access, _refresh, _credential_id = grant_coding_agent(raw_client, token)
    try:
        missing = mcp_tool(raw_client, access, "teach_next_node")
        assert missing.status_code == 200, missing.text
        assert missing.json()["isError"] is True
        assert missing.json()["content"] == [{"type": "text", "text": "No active Roadmap"}]
        assert "structuredContent" not in missing.json()

        persist_graph_ready(
            user,
            {
                "type": "graph_ready",
                "graph": [
                    _node("empty-node", status=SkillStatus.RECOMENDADO, title="Empty", tasks=[]),
                ],
            },
            graph_run_id="run-teach-empty",
            goal_id="rag-engineer",
        )
        no_tasks = mcp_tool(raw_client, access, "teach_next_node")
        assert no_tasks.status_code == 200, no_tasks.text
        assert no_tasks.json()["isError"] is True
        assert no_tasks.json()["content"] == [{"type": "text", "text": "No Next Node"}]
        assert "structuredContent" not in no_tasks.json()
    finally:
        _clear_credentials()
