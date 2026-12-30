"""Conversations, sensitive data, shared evidence and the export (LABS01-251, 29 to 39)."""

from __future__ import annotations

import io
import json
import zipfile
from collections.abc import Callable
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from career_forge.ai.run import set_graph_run_store
from career_forge.ai.tools import assistant_llm
from career_forge.auth.providers import get_auth_provider
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.db.stores.postgres_graph_run import PostgresGraphRunStore
from tests.privacy_support import stored_in
from tests.test_mastery import BRANCHES, forge, learner, validate
from tests.test_study import FakeModel, ask, contents, model, thread

__all__ = ["learner", "model", "validate"]

KEY = "sk-proj-" + "a1B2c3D4e5F6g7H8i9J0k1L2"


def save(client: TestClient, learner: str, body: str, node_id: str = "root", **extra: Any) -> str:
    response = client.post(
        "/study/evidence",
        json={"user_id": learner, "node_id": node_id, "kind": "explanation", "body": body, **extra},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def conversations(client: TestClient, learner: str) -> list[dict]:
    response = client.get("/me/conversations", params={"user_id": learner})
    assert response.status_code == 200, response.text
    return response.json()["items"]


# --- Conversations ----------------------------------------------------------


def test_she_deletes_one_conversation_and_the_ai_forgets_it(
    client: TestClient, learner: str, model: list, validate: Callable[..., dict],
) -> None:
    set_graph_run_store(PostgresGraphRunStore())
    marker = f"TALK{uuid4().hex[:10]}"
    forge(learner, BRANCHES)
    validate("root", 90)
    note = save(client, learner, "my own note")
    ask(client, learner, "tutor", f"remember {marker}", node_id="root")
    ask(client, learner, "mentor", "hello mentor")

    listed = conversations(client, learner)
    assert {(item["assistant"], item["node_title"], item["messages"]) for item in listed} == {
        ("tutor", "ROOT", 2), ("mentor", None, 2),
    }
    tutor = next(item for item in listed if item["assistant"] == "tutor")
    gone = client.delete(f"/me/conversations/{tutor['id']}", params={"user_id": learner})
    assert gone.status_code == 204, gone.text

    assert [item["assistant"] for item in conversations(client, learner)] == ["mentor"]
    ask(client, learner, "tutor", "what do you remember?", node_id="root")
    assert marker not in str(model[-1])
    assert stored_in(marker) == []
    # Her note and her official result do not depend on a conversation.
    kept = client.get("/study/evidence", params={"user_id": learner, "node_id": "root"}).json()
    assert [item["id"] for item in kept["evidence"]] == [note]
    current = client.get("/roadmap/current", params={"user_id": learner}).json()
    assert current["nodes"][0]["status"] == "aprovado"


def test_she_deletes_every_conversation_even_from_before_the_first_roadmap(
    client: TestClient, learner: str, model: list,
) -> None:
    other = f"other-{uuid4().hex[:8]}"
    nodes = client.get("/roadmap/current", params={"user_id": learner}).json()["nodes"]
    ask(client, learner, "tutor", "before any roadmap", node_id=nodes[0]["node_id"])
    forge(learner, BRANCHES)
    ask(client, learner, "mentor", "after")
    ask(client, other, "mentor", "hers")
    listed = conversations(client, learner)
    assert {item["roadmap_title"] is None for item in listed} == {True, False}

    foreign = conversations(client, other)[0]["id"]
    refused = client.delete(f"/me/conversations/{foreign}", params={"user_id": learner})
    assert refused.status_code == 404
    assert client.delete("/me/conversations", params={"user_id": learner}).status_code == 204
    assert conversations(client, learner) == []
    assert len(conversations(client, other)) == 1


def test_a_reply_written_from_a_deleted_conversation_is_dropped(
    client: TestClient, learner: str, model: list, monkeypatch: pytest.MonkeyPatch,
) -> None:
    forge(learner, BRANCHES)
    ask(client, learner, "tutor", "first", node_id="root")

    class DeletesMeanwhile(FakeModel):
        def invoke(self, **kwargs: Any) -> Any:
            # Another tab: its own client, because this one is still waiting.
            headers = {"Authorization": f"Bearer {get_auth_provider().mint_email(learner)}"}
            gone = TestClient(client.app).delete("/me/conversations", headers=headers)
            assert gone.status_code == 204
            return super().invoke(**kwargs)

    monkeypatch.setattr(assistant_llm, "StructuredToolClient", DeletesMeanwhile)
    assert ask(client, learner, "tutor", "second", node_id="root").status_code == 409
    assert contents(thread(client, learner, "tutor", node_id="root")) == []


def test_conversations_never_reach_the_tracing_service(
    client: TestClient, learner: str, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from langsmith.utils import tracing_is_enabled

    seen: list[object] = []

    class Watches(FakeModel):
        def invoke(self, **kwargs: Any) -> Any:
            seen.append(tracing_is_enabled())
            return super().invoke(**kwargs)

    monkeypatch.setattr(assistant_llm, "StructuredToolClient", Watches)
    monkeypatch.setenv("LANGCHAIN_TRACING_V2", "true")
    forge(learner, BRANCHES)
    assert ask(client, learner, "tutor", "hi", node_id="root").status_code == 200
    assert ask(client, learner, "mentor", "hi").status_code == 200
    assert seen == [False, False]


# --- Sensitive data ---------------------------------------------------------


@pytest.mark.parametrize(
    ("body", "kind", "hidden"),
    [
        (f"client = OpenAI('{KEY}')", "secret", KEY),
        ("AWS AKIAIOSFODNN7EXAMPLE", "secret", "AKIAIOSFODNN7EXAMPLE"),
        ("DB_PASSWORD=correct-horse", "secret", "correct-horse"),
        ('{"api_key": "abc12345"}', "secret", "abc12345"),
        ("minha senha: girassol99", "secret", "girassol99"),
        ("postgres://ana:s3nh4@db/app", "secret", "s3nh4"),
        ("Authorization: Bearer abcdef123456", "secret", "abcdef123456"),
        (
            "-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----",
            "secret", "MIIabc",
        ),
        ("SECRET_KEY='django-insecure-x7'", "secret", "django-insecure-x7"),
        ("JWT_SECRET_KEY=abcdefgh", "secret", "abcdefgh"),
        ("SECRET_KEY_BASE=abcdefgh", "secret", "abcdefgh"),
        ("DB_PASS=correct-horse", "secret", "correct-horse"),
        ("stripe whsec_abcdefghijklmnop1234", "secret", "whsec_abcdefghijklmnop1234"),
        ("Authorization: Basic YW5hOnNlbmhh", "secret", "YW5hOnNlbmhh"),
        ("password=Tr0ubador(3x", "secret", "Tr0ubador(3x"),
        ("senha: $enhaForte9", "secret", "$enhaForte9"),
        ("password=abc123,rest99", "secret", "abc123,rest99"),
        ('password = "correct horse battery"', "secret", "correct horse battery"),
        ("cpf: 12345678901", "document", "12345678901"),
        ("whats 11987654321", "phone", "11987654321"),
        ("fale com ana.silva@example.com", "email", "ana.silva@example.com"),
        ("CPF 529.982.247-25", "document", "529.982.247-25"),
        ("cartão 4111 1111 1111 1111", "card", "4111 1111 1111 1111"),
        ("ligue (11) 98765-4321", "phone", "(11) 98765-4321"),
        ("call +1 415 555 2671", "phone", "+1 415 555 2671"),
    ],
)
def test_flagged_text_is_hidden_from_the_tutor_unless_she_says_otherwise(
    client: TestClient, learner: str, model: list, body: str, kind: str, hidden: str,
) -> None:
    forge(learner, BRANCHES)
    note = save(client, learner, body)
    listed = client.get("/study/evidence", params={"user_id": learner, "node_id": "root"}).json()
    (item,) = listed["evidence"]
    assert kind in {found["kind"] for found in item["sensitive"]}
    assert item["body"] == body

    ask(client, learner, "tutor", "look", node_id="root", evidence_ids=[note])
    assert hidden not in model[-1]["user"]
    ask(
        client, learner, "tutor", "look", node_id="root", evidence_ids=[note],
        reveal_ids=[note], reviewed_at={note: item["updated_at"]},
    )
    assert hidden in model[-1]["user"] or json.dumps(hidden)[1:-1] in model[-1]["user"]


@pytest.mark.parametrize(
    "body",
    [
        "recall@5 went from 0.52 to 0.81 with chunks of 512 tokens",
        "def token_count(text): return len(text)",
        "max_tokens=4096, password_field = Input()",
        "password = os.environ['DB_PASSWORD']; token = get_token(user)",
        "PASSWORD=$DB_PASSWORD, secret: ${{ secrets.DEPLOY }}, api_key = <your-key>",
        "password: string; max_tokens = 128000",
        "2026-12-26 10:30:00 run 20261226103000",
        "commit 5364b44, ids 123456789012",
        "https://example.com/docs?page=2",
    ],
)
def test_ordinary_work_is_not_flagged(client: TestClient, learner: str, body: str) -> None:
    forge(learner, BRANCHES)
    save(client, learner, body)
    listed = client.get("/study/evidence", params={"user_id": learner, "node_id": "root"}).json()
    assert listed["evidence"][0]["sensitive"] == []


# --- Evidence in a shared copy ----------------------------------------------


def share(client: TestClient, learner: str, roadmap: str, **body: Any) -> tuple[dict, dict]:
    """The preview she approved and what the recipient reads."""
    who = {"user_id": learner}
    preview = client.get(f"/me/forges/{roadmap}/share-preview", params={**who, **body})
    assert preview.status_code == 200, preview.text
    approved = {**body, "preview_version": preview.json()["version"]}
    minted = client.post(f"/me/forges/{roadmap}/share", params=who, json=approved)
    assert minted.status_code == 200, minted.text
    seen = preview.json()
    assert seen.pop("version")
    return seen, minted.json()


def read(raw_client: TestClient, link: dict) -> dict:
    response = raw_client.get(f"/public/share/{link['token']}")
    assert response.status_code == 200, response.text
    return response.json()


def test_a_shared_copy_has_only_the_evidence_she_picked(client: TestClient, learner: str) -> None:
    roadmap = forge(learner, BRANCHES)
    picked = save(client, learner, f"chosen {KEY}", title="My result")
    private = f"PRIV{uuid4().hex[:8]}"
    save(client, learner, private)

    plain_preview, plain = share(client, learner, roadmap)
    assert plain_preview["evidence"] == [] and read(client, plain)["evidence"] == []

    preview, link = share(client, learner, roadmap, evidence_ids=[picked])
    seen = read(client, link)
    assert seen == preview
    (item,) = seen["evidence"]
    assert item["title"] == "My result" and item["node_title"] == "ROOT"
    assert KEY not in item["body"] and item["body"].startswith("chosen ")
    assert private not in str(seen)
    assert picked not in str(seen)

    preview, link = share(
        client, learner, roadmap, evidence_ids=[picked], reveal_ids=[picked],
    )
    assert KEY in preview["evidence"][0]["body"]
    assert KEY in read(client, link)["evidence"][0]["body"]


def test_a_link_is_only_made_from_the_copy_she_saw(client: TestClient, learner: str) -> None:
    roadmap = forge(learner, BRANCHES)
    note = save(client, learner, "fine to publish")
    who = {"user_id": learner}
    pick = {"evidence_ids": [note], "reveal_ids": [note]}

    def seen() -> str:
        path = f"/me/forges/{roadmap}/share-preview"
        return client.get(path, params={**who, **pick}).json()["version"]

    def create(version: str) -> int:
        body = {**pick, "preview_version": version}
        return client.post(f"/me/forges/{roadmap}/share", params=who, json=body).status_code

    before = seen()
    denied = client.post(f"/me/forges/{roadmap}/share", params=who, json=pick)
    assert denied.status_code == 409
    client.put(
        f"/study/evidence/{note}", params=who, json={"kind": "explanation", "body": KEY},
    )
    assert create(before) == 409
    assert client.get("/me/shares", params=who).json()["items"] == []
    assert create(seen()) == 200


def test_deleted_evidence_leaves_every_shared_copy(client: TestClient, learner: str) -> None:
    roadmap = forge(learner, BRANCHES)
    marker = f"EVID{uuid4().hex[:10]}"
    gone, kept = save(client, learner, marker), save(client, learner, "stays")
    _, first = share(client, learner, roadmap, evidence_ids=[gone, kept])
    client.put(
        f"/study/evidence/{gone}", params={"user_id": learner},
        json={"kind": "explanation", "body": f"{marker} edited"},
    )
    _, second = share(client, learner, roadmap, evidence_ids=[gone])
    # Each copy keeps what she approved at that moment.
    assert read(client, first)["evidence"][0]["body"] == marker
    assert read(client, second)["evidence"][0]["body"] == f"{marker} edited"
    counts = [
        item["evidence_count"]
        for item in client.get("/me/shares", params={"user_id": learner}).json()["items"]
    ]
    assert sorted(counts) == [1, 2]

    client.delete(f"/study/evidence/{gone}", params={"user_id": learner})
    assert [item["body"] for item in read(client, first)["evidence"]] == ["stays"]
    assert read(client, second)["evidence"] == []
    assert stored_in(marker) == []


def test_only_her_evidence_on_this_roadmap_can_be_shared(client: TestClient, learner: str) -> None:
    first, second = forge(learner, BRANCHES), forge(learner, BRANCHES)
    other = f"other-{uuid4().hex[:8]}"
    forge(other, BRANCHES)
    for stranger in (
        save(client, other, "hers"), save(client, learner, "x", roadmap_id=second),
    ):
        path, who, pick = f"/me/forges/{first}", {"user_id": learner}, {"evidence_ids": [stranger]}
        assert client.get(f"{path}/share-preview", params={**who, **pick}).status_code == 404
        assert client.post(f"{path}/share", params=who, json=pick).status_code == 404


def test_evidence_of_a_whole_roadmap_can_be_listed(client: TestClient, learner: str) -> None:
    roadmap = forge(learner, BRANCHES)
    save(client, learner, "one", node_id="root")
    save(client, learner, "two", node_id="left")
    listed = client.get(
        "/study/evidence", params={"user_id": learner, "roadmap_id": roadmap},
    ).json()
    assert [item["node_title"] for item in listed["evidence"]] == ["ROOT", "LEFT"]


# --- Export -----------------------------------------------------------------


def test_the_export_has_the_five_groups_and_no_secret(
    client: TestClient, learner: str, model: list, validate: Callable[..., dict],
) -> None:
    secret, foreign = f"HASH{uuid4().hex}", f"ALHEIO{uuid4().hex[:8]}"
    first = forge(learner, BRANCHES)
    validate("root", 90)
    save(client, learner, "EVIDENCE-MARK")
    ask(client, learner, "tutor", "TALK-MARK", node_id="root")
    forge(learner, BRANCHES)
    other = f"other-{uuid4().hex[:8]}"
    forge(other, BRANCHES)
    save(client, other, foreign)
    with SessionLocal() as session:
        user = ensure_user(session, learner)
        user.display_name, user.email = "Ana Export", f"{learner}@example.com"
        user.password_hash = user.borderless_access_token = secret
        user.stripe_customer_id = secret
        session.commit()
    _, link = share(client, learner, first)

    response = client.get("/me/export", params={"user_id": learner})
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "application/zip"
    assert response.headers["cache-control"] == "private, no-store"
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        files = {name: archive.read(name).decode() for name in archive.namelist()}
    data = json.loads(files["career-forge.json"])
    assert set(data) == {
        "exported_at", "profile", "roadmaps", "assessments", "evidence", "conversations",
    }
    assert data["profile"]["name"] == "Ana Export"
    assert [len(item["nodes"]) for item in data["roadmaps"]] == [4, 4]
    assert data["assessments"][0]["score"] == 90
    assert data["assessments"][0]["answers"]
    assert data["evidence"][0]["body"] == "EVIDENCE-MARK"
    assert data["conversations"][0]["messages"][0]["content"] == "TALK-MARK"
    readable = files["career-forge.md"]
    for expected in ("Ana Export", "EVIDENCE-MARK", "TALK-MARK", "90"):
        assert expected in readable
    for text in files.values():
        assert secret not in text and foreign not in text and link["token"] not in text


def test_the_export_waits_for_an_open_official_attempt(
    client: TestClient, learner: str, model: list,
) -> None:
    forge(learner, BRANCHES)
    ask(client, learner, "tutor", "help me", node_id="root")
    who = {"user_id": learner}
    client.get("/validation/questions", params={**who, "node_id": "root", "modality": "interview"})
    assert client.get("/me/export", params=who).status_code == 409


# --- Deletion request -------------------------------------------------------


def test_she_reads_the_effects_and_follows_the_request(client: TestClient, learner: str) -> None:
    who = {"user_id": learner}
    forge(learner, BRANCHES)
    before = client.get("/me/privacy", params=who).json()
    assert before["deletion_requested_at"] is None
    # No term is promised while the team has not set one.
    assert before["deletion_within_days"] is None and before["backups_kept_days"] is None
    asked = client.post("/me/privacy/deletion-request", params=who, json={"confirm": True})
    assert asked.json()["deletion_requested_at"]
    # Her own copy can still be taken while the request is pending.
    assert client.get("/me/export", params=who).status_code == 200
