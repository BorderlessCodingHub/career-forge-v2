"""Coding agent Roadmap list and read (LABS01-235).

Seams: GET /agent/roadmaps and GET /agent/roadmap with a Learner agent credential.
The browser access JWT is not that credential. Listing and reading do not
switch the active Roadmap, and the static catalog is not this surface.
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.auth.providers import get_auth_provider
from career_forge.ai.graphs.diagnosis import build_diagnosis_response
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.user_skill_node import UserSkillNode as UserSkillNodeRow
from career_forge.db.repositories.user import ensure_user, get_by_external_id
from career_forge.db.session import SessionLocal
from career_forge.schemas.common import Priority, SkillStatus, UserSkillNode
from career_forge.schemas.diagnosis import DiagnosisRequest
from career_forge.services.career_forge_password import hash_password
from career_forge.services.forge_persistence import persist_graph_ready

_CATALOG_NODE = "rag-embeddings"
_CATALOG_TITLE = "Production RAG & Advanced Retrieval"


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


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _secret(raw_client: TestClient, external_id: str, email: str) -> str:
    token = _learner(external_id, email=email)
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    visit = opened.json()
    allowed = raw_client.post(
        f"/me/agent-connects/{visit['id']}/allow",
        headers={**_auth(token), "X-Career-Forge-Browser": "this-page"},
    )
    assert allowed.status_code == 200, allowed.text
    collected = raw_client.get(
        f"/agent/connect/{visit['id']}",
        headers=_auth(visit["claim"]),
    )
    assert collected.status_code == 200, collected.text
    return collected.json()["secret"]


def _clear_credentials() -> None:
    with SessionLocal() as session:
        session.execute(delete(LearnerAgentCredential))
        session.commit()


def test_no_active_forge_lists_nothing_and_the_read_fails(raw_client: TestClient) -> None:
    secret = _secret(raw_client, "user-agent-roadmap-empty", "ana-empty@example.com")
    try:
        listed = raw_client.get("/agent/roadmaps", headers=_auth(secret))
        assert listed.status_code == 200, listed.text
        assert listed.json() == {"roadmaps": []}
        assert _CATALOG_NODE not in listed.text
        assert _CATALOG_TITLE not in listed.text

        read = raw_client.get("/agent/roadmap", headers=_auth(secret))
        assert read.status_code == 404, read.text
        assert _CATALOG_NODE not in read.text
        assert _CATALOG_TITLE not in read.text
    finally:
        _clear_credentials()


def _nodes(prefix: str, *, mastery: int) -> list[dict]:
    return [
        UserSkillNode(
            node_id=f"{prefix}-a",
            title=f"{prefix} A",
            status=SkillStatus.RECOMENDADO,
            mastery_score=mastery,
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
        ).model_dump(mode="json"),
        UserSkillNode(
            node_id=f"{prefix}-b",
            title=f"{prefix} B",
            status=SkillStatus.BLOQUEADO,
            mastery_score=0,
            priority=Priority.MEDIUM,
            rationale="later",
            prerequisites=[f"{prefix}-a"],
            key_concepts=[],
            tasks=[],
            references=[],
        ).model_dump(mode="json"),
    ]


def test_list_shows_saved_roadmaps_and_read_matches_the_active_one(
    raw_client: TestClient,
) -> None:
    user = "user-agent-roadmap-saved"
    secret = _secret(raw_client, user, "ana-saved@example.com")
    token = get_auth_provider().mint_email(user)
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": _nodes("first", mastery=10)},
        graph_run_id="run-agent-first",
        goal_id="rag-engineer",
    )
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": _nodes("second", mastery=40)},
        graph_run_id="run-agent-second",
        goal_id="agent-engineer",
    )
    try:
        before = raw_client.get("/me/forges", headers=_auth(token))
        assert before.status_code == 200, before.text
        active_before = next(item["public_id"] for item in before.json()["items"] if item["is_active"])

        listed = raw_client.get("/agent/roadmaps", headers=_auth(secret))
        assert listed.status_code == 200, listed.text
        roadmaps = listed.json()["roadmaps"]
        by_goal = {item["goal"]: item for item in roadmaps}
        assert set(by_goal) == {"rag-engineer", "agent-engineer"}
        assert by_goal["rag-engineer"]["title"] == "Roadmap · rag-engineer"
        assert by_goal["rag-engineer"]["active"] is False
        assert by_goal["agent-engineer"]["title"] == "Roadmap · agent-engineer"
        assert by_goal["agent-engineer"]["active"] is True
        product_times = {item["goal_id"]: item["created_at"] for item in before.json()["items"]}
        assert by_goal["rag-engineer"]["forged_at"] == product_times["rag-engineer"]
        assert by_goal["agent-engineer"]["forged_at"] == product_times["agent-engineer"]

        product = raw_client.get("/roadmap/current", headers=_auth(token))
        assert product.status_code == 200, product.text
        read = raw_client.get("/agent/roadmap", headers=_auth(secret))
        assert read.status_code == 200, read.text
        assert read.json() == product.json()
        active_node = next(node for node in read.json()["nodes"] if node["node_id"] == "second-a")
        assert active_node["status"] == "recomendado"
        assert active_node["mastery_score"] == 40
        assert active_node["outcomes"] == ["A working retrieval path"]
        assert active_node["tasks"][0]["id"] == "second-task"
        assert active_node["tasks"][0]["outcome"] == "A working retrieval path"
        assert active_node["references"][0]["id"] == "second-ref"
        locked = next(node for node in read.json()["nodes"] if node["node_id"] == "second-b")
        assert locked["prerequisites"] == ["second-a"]
        assert "first-a" not in {node["node_id"] for node in read.json()["nodes"]}

        after = raw_client.get("/me/forges", headers=_auth(token))
        active_after = next(item["public_id"] for item in after.json()["items"] if item["is_active"])
        assert active_after == active_before
        assert active_after == next(
            item["public_id"]
            for item in after.json()["items"]
            if item["graph_run_id"] == "run-agent-second"
        )
    finally:
        _clear_credentials()


def test_browser_jwt_and_a_revoked_credential_cannot_list_or_read(
    raw_client: TestClient,
) -> None:
    user = "user-agent-roadmap-revoked"
    token = _learner(user, email="ana-revoked@example.com")
    created = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Cursor", "password": "correct-horse"},
    )
    assert created.status_code == 200, created.text
    secret = created.json()["secret"]
    credential_id = created.json()["id"]
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": _nodes("kept", mastery=15)},
        graph_run_id="run-agent-revoked",
        goal_id="rag-engineer",
    )
    try:
        for path in ("/agent/roadmaps", "/agent/roadmap"):
            browser = raw_client.get(path, headers=_auth(token))
            assert browser.status_code == 401, browser.text

        revoked = raw_client.delete(
            f"/me/agent-credentials/{credential_id}",
            headers=_auth(token),
        )
        assert revoked.status_code == 204, revoked.text
        for path in ("/agent/roadmaps", "/agent/roadmap"):
            denied = raw_client.get(path, headers=_auth(secret))
            assert denied.status_code == 401, denied.text
    finally:
        _clear_credentials()


def test_paywall_blocks_a_new_forge_and_the_existing_roadmap_stays_readable(
    raw_client: TestClient,
) -> None:
    user = "user-agent-roadmap-paywall"
    secret = _secret(raw_client, user, "ana-paywall@example.com")
    token = get_auth_provider().mint_email(user)
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": _nodes("paid", mastery=25)},
        graph_run_id="run-agent-paywall",
        goal_id="llm-evals",
    )
    with SessionLocal() as session:
        row = ensure_user(session, user)
        row.membership_label = "external"
        row.membership_entitled = False
        row.billing_entitled = False
        row.lifetime_forge_started_at = datetime.now(UTC)
        session.commit()
    try:
        diagnosis = build_diagnosis_response(
            DiagnosisRequest(
                goal_id="rag-engineer",
                motivation="I want to ship grounded RAG systems in production.",
                answers={"level": "beginner"},
            ),
        )
        blocked = raw_client.post(
            "/forge/runs",
            headers=_auth(token),
            json={"user_id": user, "diagnosis": diagnosis.model_dump(mode="json")},
        )
        assert blocked.status_code == 402, blocked.text
        assert blocked.json()["detail"]["code"] == "paywall"

        listed = raw_client.get("/agent/roadmaps", headers=_auth(secret))
        assert listed.status_code == 200, listed.text
        assert listed.json()["roadmaps"][0]["goal"] == "llm-evals"
        assert listed.json()["roadmaps"][0]["active"] is True

        read = raw_client.get("/agent/roadmap", headers=_auth(secret))
        assert read.status_code == 200, read.text
        assert {node["node_id"] for node in read.json()["nodes"]} == {"paid-a", "paid-b"}
        assert _CATALOG_NODE not in read.text
    finally:
        _clear_credentials()


def test_another_learners_roadmap_stays_out_of_the_list_and_the_read(
    raw_client: TestClient,
) -> None:
    owner = "user-agent-roadmap-owner"
    other = "user-agent-roadmap-other"
    secret = _secret(raw_client, owner, "ana-owner@example.com")
    _secret(raw_client, other, "bia-other@example.com")
    persist_graph_ready(
        owner,
        {"type": "graph_ready", "graph": _nodes("mine", mastery=12)},
        graph_run_id="run-agent-owner",
        goal_id="rag-engineer",
    )
    persist_graph_ready(
        other,
        {"type": "graph_ready", "graph": _nodes("hers", mastery=80)},
        graph_run_id="run-agent-other",
        goal_id="fine-tuning",
    )
    try:
        listed = raw_client.get("/agent/roadmaps", headers=_auth(secret))
        assert listed.status_code == 200, listed.text
        assert [item["goal"] for item in listed.json()["roadmaps"]] == ["rag-engineer"]
        read = raw_client.get("/agent/roadmap", headers=_auth(secret))
        assert read.status_code == 200, read.text
        assert {node["node_id"] for node in read.json()["nodes"]} == {"mine-a", "mine-b"}
    finally:
        _clear_credentials()


def test_read_fails_when_the_product_would_fall_back_to_the_catalog(
    raw_client: TestClient,
) -> None:
    user = "user-agent-roadmap-catalog"
    secret = _secret(raw_client, user, "ana-catalog@example.com")
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": _nodes("gone", mastery=5)},
        graph_run_id="run-agent-catalog",
        goal_id="rag-engineer",
    )
    with SessionLocal() as session:
        account = get_by_external_id(session, user)
        assert account is not None
        session.execute(delete(UserSkillNodeRow).where(UserSkillNodeRow.user_id == account.id))
        session.commit()
    try:
        listed = raw_client.get("/agent/roadmaps", headers=_auth(secret))
        assert listed.status_code == 200, listed.text
        assert [item["goal"] for item in listed.json()["roadmaps"]] == ["rag-engineer"]

        read = raw_client.get("/agent/roadmap", headers=_auth(secret))
        assert read.status_code == 404, read.text
        assert _CATALOG_NODE not in read.text
        assert _CATALOG_TITLE not in read.text
    finally:
        _clear_credentials()
