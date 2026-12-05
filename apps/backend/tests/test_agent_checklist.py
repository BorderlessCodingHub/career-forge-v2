"""Coding agent marks or unmarks one Task or Reference (LABS01-236).

Seam: PATCH /agent/roadmap/nodes/{node_id}/checklist with a Learner agent
credential. The browser access JWT is not that credential. The call does not
switch the active Roadmap. A locked Node is refused here. The product
checklist is a different route and keeps today's rule.
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import delete, update

from career_forge.auth.providers import get_auth_provider
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.user_skill_node import UserSkillNode as UserSkillNodeRow
from career_forge.db.repositories.user import ensure_user, get_by_external_id
from career_forge.db.session import SessionLocal
from career_forge.schemas.common import Priority, SkillStatus, UserSkillNode
from career_forge.services.career_forge_password import hash_password
from career_forge.services.forge_persistence import persist_graph_ready

_PAST_PRESENCE = datetime(2020, 1, 1, tzinfo=UTC)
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
        user.roadmap_presence_at = _PAST_PRESENCE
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


def _fresh_progress(external_id: str) -> None:
    """Checklist ticks survive a later forge of the same nodes. Tests start unticked."""
    with SessionLocal() as session:
        user = get_by_external_id(session, external_id)
        assert user is not None
        session.execute(
            update(UserSkillNodeRow)
            .where(UserSkillNodeRow.user_id == user.id)
            .values(checklist_progress={}),
        )
        user.roadmap_presence_at = _PAST_PRESENCE
        session.commit()


def _presence(external_id: str) -> datetime | None:
    with SessionLocal() as session:
        user = get_by_external_id(session, external_id)
        assert user is not None
        return user.roadmap_presence_at


def _node(prefix: str, *, status: SkillStatus, mastery: int) -> dict:
    return UserSkillNode(
        node_id=f"{prefix}-a",
        title=f"{prefix} A",
        status=status,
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
    ).model_dump(mode="json")


def test_one_call_marks_one_task_on_the_active_roadmap(raw_client: TestClient) -> None:
    user = "user-agent-checklist-mark"
    secret = _secret(raw_client, user, "ana-mark@example.com")
    token = get_auth_provider().mint_email(user)
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": [_node("older", status=SkillStatus.RECOMENDADO, mastery=10)]},
        graph_run_id="run-agent-checklist-older",
        goal_id="rag-engineer",
    )
    persist_graph_ready(
        user,
        {
            "type": "graph_ready",
            "graph": [
                _node("open", status=SkillStatus.RECOMENDADO, mastery=40),
                _node("locked", status=SkillStatus.BLOQUEADO, mastery=0),
            ],
        },
        graph_run_id="run-agent-checklist-open",
        goal_id="agent-engineer",
    )
    _fresh_progress(user)
    try:
        before = raw_client.get("/me/forges", headers=_auth(token))
        assert before.status_code == 200, before.text
        active_before = next(item["public_id"] for item in before.json()["items"] if item["is_active"])

        marked = raw_client.patch(
            "/agent/roadmap/nodes/open-a/checklist",
            headers=_auth(secret),
            json={"item_type": "task", "item_id": "open-task", "done": True},
        )
        assert marked.status_code == 200, marked.text
        node = next(item for item in marked.json()["nodes"] if item["node_id"] == "open-a")
        assert node["tasks"][0]["done"] is True
        assert node["tasks"][0]["id"] == "open-task"
        assert node["references"][0]["done"] is False
        assert node["status"] == "recomendado"
        assert node["mastery_score"] == 40
        assert node["checklist_completed"] == 1
        assert {item["node_id"] for item in marked.json()["nodes"]} == {"open-a", "locked-a"}

        shown = raw_client.get("/agent/roadmap", headers=_auth(secret))
        assert shown.status_code == 200, shown.text
        shown_node = next(item for item in shown.json()["nodes"] if item["node_id"] == "open-a")
        assert shown_node["tasks"][0]["done"] is True
        assert shown_node["references"][0]["done"] is False
        assert shown_node["status"] == "recomendado"
        assert shown_node["mastery_score"] == 40

        product = raw_client.get("/roadmap/current", headers=_auth(token))
        assert product.status_code == 200, product.text
        product_node = next(item for item in product.json()["nodes"] if item["node_id"] == "open-a")
        assert product_node["tasks"][0]["done"] is True
        assert product_node["status"] == "recomendado"
        assert product_node["mastery_score"] == 40

        after = raw_client.get("/me/forges", headers=_auth(token))
        active_after = next(item["public_id"] for item in after.json()["items"] if item["is_active"])
        assert active_after == active_before

        presence = _presence(user)
        assert presence is not None
        assert presence > _PAST_PRESENCE
    finally:
        _clear_credentials()


def test_a_locked_node_is_refused_and_stays_unticked(raw_client: TestClient) -> None:
    user = "user-agent-checklist-locked"
    secret = _secret(raw_client, user, "ana-locked@example.com")
    persist_graph_ready(
        user,
        {
            "type": "graph_ready",
            "graph": [
                _node("open", status=SkillStatus.RECOMENDADO, mastery=40),
                _node("locked", status=SkillStatus.BLOQUEADO, mastery=0),
            ],
        },
        graph_run_id="run-agent-checklist-locked",
        goal_id="agent-engineer",
    )
    _fresh_progress(user)
    try:
        refused = raw_client.patch(
            "/agent/roadmap/nodes/locked-a/checklist",
            headers=_auth(secret),
            json={"item_type": "task", "item_id": "locked-task", "done": True},
        )
        assert refused.status_code == 403, refused.text

        shown = raw_client.get("/agent/roadmap", headers=_auth(secret))
        assert shown.status_code == 200, shown.text
        locked = next(item for item in shown.json()["nodes"] if item["node_id"] == "locked-a")
        assert locked["tasks"][0]["done"] is False
        assert locked["references"][0]["done"] is False
        assert locked["status"] == "bloqueado"
        assert locked["mastery_score"] == 0
        assert locked["checklist_completed"] == 0
        assert _presence(user) == _PAST_PRESENCE
    finally:
        _clear_credentials()


def test_one_call_marks_one_reference_and_leaves_the_task(raw_client: TestClient) -> None:
    user = "user-agent-checklist-reference"
    secret = _secret(raw_client, user, "ana-reference@example.com")
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": [_node("open", status=SkillStatus.RECOMENDADO, mastery=22)]},
        graph_run_id="run-agent-checklist-reference",
        goal_id="rag-engineer",
    )
    _fresh_progress(user)
    try:
        marked = raw_client.patch(
            "/agent/roadmap/nodes/open-a/checklist",
            headers=_auth(secret),
            json={"item_type": "reference", "item_id": "open-ref", "done": True},
        )
        assert marked.status_code == 200, marked.text
        node = next(item for item in marked.json()["nodes"] if item["node_id"] == "open-a")
        assert node["references"][0]["done"] is True
        assert node["references"][0]["id"] == "open-ref"
        assert node["tasks"][0]["done"] is False
        assert node["status"] == "recomendado"
        assert node["mastery_score"] == 22
        assert node["checklist_completed"] == 1
        assert _presence(user) is not None
        assert _presence(user) > _PAST_PRESENCE
    finally:
        _clear_credentials()


def test_clearing_a_tick_does_not_count_as_roadmap_presence(raw_client: TestClient) -> None:
    user = "user-agent-checklist-clear"
    secret = _secret(raw_client, user, "ana-clear@example.com")
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": [_node("open", status=SkillStatus.RECOMENDADO, mastery=33)]},
        graph_run_id="run-agent-checklist-clear",
        goal_id="llm-evals",
    )
    _fresh_progress(user)
    try:
        marked = raw_client.patch(
            "/agent/roadmap/nodes/open-a/checklist",
            headers=_auth(secret),
            json={"item_type": "task", "item_id": "open-task", "done": True},
        )
        assert marked.status_code == 200, marked.text
        stamped = _presence(user)
        assert stamped is not None
        assert stamped > _PAST_PRESENCE

        cleared = raw_client.patch(
            "/agent/roadmap/nodes/open-a/checklist",
            headers=_auth(secret),
            json={"item_type": "task", "item_id": "open-task", "done": False},
        )
        assert cleared.status_code == 200, cleared.text
        node = next(item for item in cleared.json()["nodes"] if item["node_id"] == "open-a")
        assert node["tasks"][0]["done"] is False
        assert node["references"][0]["done"] is False
        assert node["status"] == "recomendado"
        assert node["mastery_score"] == 33
        assert node["checklist_completed"] == 0
        assert _presence(user) == stamped
    finally:
        _clear_credentials()


def test_the_product_checklist_still_ticks_a_locked_node(raw_client: TestClient) -> None:
    user = "user-agent-checklist-product"
    secret = _secret(raw_client, user, "ana-product@example.com")
    token = get_auth_provider().mint_email(user)
    persist_graph_ready(
        user,
        {
            "type": "graph_ready",
            "graph": [_node("locked", status=SkillStatus.BLOQUEADO, mastery=0)],
        },
        graph_run_id="run-agent-checklist-product",
        goal_id="agent-engineer",
    )
    _fresh_progress(user)
    try:
        ticked = raw_client.patch(
            "/roadmap/nodes/locked-a/checklist",
            headers=_auth(token),
            json={"item_type": "reference", "item_id": "locked-ref", "done": True},
        )
        assert ticked.status_code == 200, ticked.text
        node = next(item for item in ticked.json()["nodes"] if item["node_id"] == "locked-a")
        assert node["references"][0]["done"] is True
        assert node["tasks"][0]["done"] is False
        assert node["status"] == "bloqueado"
        assert node["mastery_score"] == 0

        refused = raw_client.patch(
            "/agent/roadmap/nodes/locked-a/checklist",
            headers=_auth(secret),
            json={"item_type": "reference", "item_id": "locked-ref", "done": False},
        )
        assert refused.status_code == 403, refused.text
        shown = raw_client.get("/roadmap/current", headers=_auth(token))
        assert shown.status_code == 200, shown.text
        still = next(item for item in shown.json()["nodes"] if item["node_id"] == "locked-a")
        assert still["references"][0]["done"] is True
        assert still["status"] == "bloqueado"
        assert still["mastery_score"] == 0
    finally:
        _clear_credentials()


def test_checklist_fails_without_an_active_roadmap(raw_client: TestClient) -> None:
    user = "user-agent-checklist-empty"
    secret = _secret(raw_client, user, "ana-empty-check@example.com")
    try:
        marked = raw_client.patch(
            f"/agent/roadmap/nodes/{_CATALOG_NODE}/checklist",
            headers=_auth(secret),
            json={"item_type": "task", "item_id": "task-0", "done": True},
        )
        assert marked.status_code == 404, marked.text
        assert _CATALOG_NODE not in marked.text
        assert _CATALOG_TITLE not in marked.text
        assert _presence(user) == _PAST_PRESENCE
    finally:
        _clear_credentials()


def test_checklist_fails_when_the_product_would_fall_back_to_the_catalog(
    raw_client: TestClient,
) -> None:
    user = "user-agent-checklist-catalog"
    secret = _secret(raw_client, user, "ana-catalog-check@example.com")
    persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": [_node("gone", status=SkillStatus.RECOMENDADO, mastery=5)]},
        graph_run_id="run-agent-checklist-catalog",
        goal_id="rag-engineer",
    )
    with SessionLocal() as session:
        account = get_by_external_id(session, user)
        assert account is not None
        session.execute(delete(UserSkillNodeRow).where(UserSkillNodeRow.user_id == account.id))
        account.roadmap_presence_at = _PAST_PRESENCE
        session.commit()
    try:
        marked = raw_client.patch(
            f"/agent/roadmap/nodes/{_CATALOG_NODE}/checklist",
            headers=_auth(secret),
            json={"item_type": "task", "item_id": "task-0", "done": True},
        )
        assert marked.status_code == 404, marked.text
        assert _CATALOG_NODE not in marked.text
        assert _CATALOG_TITLE not in marked.text
        assert _presence(user) == _PAST_PRESENCE
    finally:
        _clear_credentials()


def test_a_revoked_credential_and_a_browser_jwt_cannot_update_the_checklist(
    raw_client: TestClient,
) -> None:
    user = "user-agent-checklist-revoked"
    token = _learner(user, email="ana-revoked-check@example.com")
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
        {"type": "graph_ready", "graph": [_node("kept", status=SkillStatus.RECOMENDADO, mastery=15)]},
        graph_run_id="run-agent-checklist-revoked",
        goal_id="rag-engineer",
    )
    _fresh_progress(user)
    body = {"item_type": "task", "item_id": "kept-task", "done": True}
    try:
        browser = raw_client.patch(
            "/agent/roadmap/nodes/kept-a/checklist",
            headers=_auth(token),
            json=body,
        )
        assert browser.status_code == 401, browser.text

        revoked = raw_client.delete(
            f"/me/agent-credentials/{credential_id}",
            headers=_auth(token),
        )
        assert revoked.status_code == 204, revoked.text
        denied = raw_client.patch(
            "/agent/roadmap/nodes/kept-a/checklist",
            headers=_auth(secret),
            json=body,
        )
        assert denied.status_code == 401, denied.text

        shown = raw_client.get("/roadmap/current", headers=_auth(token))
        assert shown.status_code == 200, shown.text
        node = next(item for item in shown.json()["nodes"] if item["node_id"] == "kept-a")
        assert node["tasks"][0]["done"] is False
        assert node["status"] == "recomendado"
        assert node["mastery_score"] == 15
        assert _presence(user) == _PAST_PRESENCE
    finally:
        _clear_credentials()
