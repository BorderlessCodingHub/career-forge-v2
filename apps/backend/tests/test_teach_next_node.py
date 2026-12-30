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


def test_teach_next_node_needs_a_roadmap_and_not_tasks(raw_client: TestClient) -> None:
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
        # A Node with no Tasks still gets a lesson, from what it aims at.
        skill = mcp_tool(raw_client, access, "teach_next_node").json()["skill"]
        assert "Node id: empty-node" in skill
        assert "1. Empty" in skill
    finally:
        _clear_credentials()


def test_she_can_ask_for_a_lesson_on_another_open_node(raw_client: TestClient) -> None:
    user = "user-teach-chosen"
    token = _learner(user, email="ana-teach-chosen@example.com")
    access, _refresh, _credential_id = grant_coding_agent(raw_client, token)
    graph = [
        _node("next-node", status=SkillStatus.RECOMENDADO, title="Next", outcome="Do next"),
        _node("open-node", status=SkillStatus.EM_ESTUDO, title="Open", outcome="Do open"),
        _node(
            "shut-node", status=SkillStatus.BLOQUEADO, title="Shut", outcome="Do shut",
            prerequisites=["next-node"],
        ),
    ]
    persist_graph_ready(
        user, {"type": "graph_ready", "graph": graph},
        graph_run_id="run-teach-chosen", goal_id="rag-engineer",
    )
    try:
        chosen = mcp_tool(raw_client, access, "teach_next_node", {"node_id": "open-node"})
        assert "Node id: open-node" in chosen.json()["skill"]
        default = mcp_tool(raw_client, access, "teach_next_node")
        assert "Node id: next-node" in default.json()["skill"]
        recommendation = mcp_tool(raw_client, access, "read_roadmap").json()["recommendation"]
        assert recommendation["node_id"] == "next-node"
        assert mcp_tool(raw_client, access, "teach_next_node", {"node_id": "shut-node"}).json().get("isError")
        assert mcp_tool(raw_client, access, "teach_next_node", {"node_id": "nope"}).json().get("isError")
    finally:
        _clear_credentials()


def test_a_tick_for_a_roadmap_she_left_is_refused(raw_client: TestClient) -> None:
    user = "user-tick-switched"
    token = _learner(user, email="ana-tick-switched@example.com")
    access, _refresh, _credential_id = grant_coding_agent(raw_client, token)
    graph = {
        "type": "graph_ready",
        "graph": [_node("same-node", status=SkillStatus.RECOMENDADO, title="Same", outcome="Do")],
    }
    try:
        persist_graph_ready(user, graph, graph_run_id="run-tick-a", goal_id="rag-engineer")
        read = mcp_tool(raw_client, access, "read_roadmap").json()["roadmap_id"]
        persist_graph_ready(user, graph, graph_run_id="run-tick-b", goal_id="rag-engineer")
        tick = {
            "node_id": "same-node", "item_type": "task", "item_id": "same-node-task", "done": True,
        }
        stale = mcp_tool(raw_client, access, "set_checklist_item", {**tick, "roadmap_id": read})
        assert stale.json().get("isError")
        # Without saying which Roadmap, it could land on the wrong one.
        assert mcp_tool(raw_client, access, "set_checklist_item", tick).json().get("isError")
        now = mcp_tool(raw_client, access, "read_roadmap").json()
        assert now["nodes"][0]["tasks"][0]["done"] is False
        done = mcp_tool(
            raw_client, access, "set_checklist_item", {**tick, "roadmap_id": now["roadmap_id"]},
        )
        assert done.json()["nodes"][0]["tasks"][0]["done"] is True
    finally:
        _clear_credentials()


def test_each_authorization_shows_when_it_was_last_used(raw_client: TestClient) -> None:
    token = _learner("user-two-cursors", email="ana-two-cursors@example.com")
    access, _refresh, used_id = grant_coding_agent(raw_client, token, name="Cursor")
    grant_coding_agent(raw_client, token, name="Cursor")
    try:
        mcp_tool(raw_client, access, "list_roadmaps")
        listed = raw_client.get(
            "/me/agent-credentials", headers={"Authorization": f"Bearer {token}"},
        ).json()["credentials"]
        assert {row["id"]: row["last_used_at"] is not None for row in listed}[used_id] is True
        assert sum(row["last_used_at"] is not None for row in listed) == 1
        assert [row["name"] for row in listed] == ["Cursor", "Cursor"]
    finally:
        _clear_credentials()


def test_an_official_attempt_gives_the_agent_no_help(raw_client: TestClient) -> None:
    user = "user-teach-paused"
    token = _learner(user, email="ana-paused@example.com")
    access, _refresh, _id = grant_coding_agent(raw_client, token, name="Codex")
    persist_graph_ready(
        user,
        {
            "type": "graph_ready",
            "graph": [
                _node(
                    "exam-node", status=SkillStatus.RECOMENDADO, title="Retrieval",
                    outcome="SECRET OUTCOME", evidence="SECRET CRITERION",
                ),
            ],
        },
        graph_run_id="run-teach-paused",
        goal_id="rag-engineer",
    )
    headers = {"Authorization": f"Bearer {token}"}
    where = {"node_id": "exam-node"}

    def act(name: str, arguments: dict | None = None):
        return mcp_tool(raw_client, access, name, arguments or {}).json()

    open_ = act("read_roadmap")
    assert "SECRET CRITERION" in str(open_)
    assert raw_client.get("/validation/questions", params=where, headers=headers).status_code == 200

    lesson = act("teach_next_node")
    assert lesson["isError"] and "official assessment" in lesson["content"][0]["text"]
    read = act("read_roadmap")
    assert "isError" not in read
    assert "SECRET" not in str(read) and "why now" not in str(read)
    paused = read
    assert paused["paused_by"]["node_id"] == "exam-node"
    task = paused["nodes"][0]["tasks"][0]
    assert task == {"id": "exam-node-task", "title": "Practice Retrieval", "done": False}
    ticked = act(
        "set_checklist_item",
        {"roadmap_id": paused["roadmap_id"], **where, "item_type": "task",
         "item_id": task["id"], "done": True},
    )
    assert "isError" not in ticked and "SECRET" not in str(ticked)
    assert ticked["nodes"][0]["tasks"][0]["done"] is True

    assert raw_client.delete("/validation/attempt", params=where, headers=headers).status_code == 204
    assert "SECRET CRITERION" in act("teach_next_node")["skill"]
