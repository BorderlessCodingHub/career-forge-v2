"""LABS01-219 — a signed-in learner reads one Fundamentals guide.
LABS01-221 — published Goals come back in catalog order.

Seam: GET /fundamentals/{goal_id}/guide?locale=
Seam: GET /fundamentals
"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime

from fastapi.testclient import TestClient

from career_forge.auth.providers import get_auth_provider
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal

ENGLISH_BODY = (
    "## Retrieve before you generate\n"
    "\n"
    "The retriever runs before the model writes.\n"
)
PORTUGUESE_BODY = (
    "## Recupere antes de gerar\n"
    "\n"
    "O recuperador corre antes de o modelo escrever.\n"
)


def _write_edition(root, goal_id: str, locale: str, body: str) -> None:
    directory = root / goal_id
    directory.mkdir(parents=True, exist_ok=True)
    (directory / f"{locale}.md").write_text(body, encoding="utf-8")


def test_signed_in_read_returns_the_requested_edition(
    client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    _write_edition(
        root,
        "rag-engineer",
        "en",
        "---\ntitle: ignored by the learner\n---\n" + ENGLISH_BODY,
    )
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    found = client.get("/fundamentals/rag-engineer/guide", params={"locale": "en"})

    assert found.status_code == 200, found.text
    assert found.json() == {
        "goal_id": "rag-engineer",
        "locale": "en",
        "body_markdown": ENGLISH_BODY,
        "sections": [],
    }


def test_missing_edition_falls_back_to_the_other_locale(
    client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    _write_edition(root, "rag-engineer", "en", ENGLISH_BODY)
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    fallback = client.get("/fundamentals/rag-engineer/guide", params={"locale": "pt-BR"})
    assert fallback.status_code == 200, fallback.text
    assert fallback.json() == {
        "goal_id": "rag-engineer",
        "locale": "en",
        "body_markdown": ENGLISH_BODY,
        "sections": [],
    }

    _write_edition(root, "agent-engineer", "pt-BR", PORTUGUESE_BODY)
    other_way = client.get("/fundamentals/agent-engineer/guide", params={"locale": "en"})
    assert other_way.status_code == 200, other_way.text
    assert other_way.json() == {
        "goal_id": "agent-engineer",
        "locale": "pt-BR",
        "body_markdown": PORTUGUESE_BODY,
        "sections": [],
    }

    _write_edition(root, "rag-engineer", "pt-BR", PORTUGUESE_BODY)
    requested = client.get("/fundamentals/rag-engineer/guide", params={"locale": "pt-BR"})
    assert requested.status_code == 200, requested.text
    assert requested.json()["locale"] == "pt-BR"
    assert requested.json()["body_markdown"] == PORTUGUESE_BODY


def test_page_path_is_not_the_json_route(
    client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    _write_edition(root, "rag-engineer", "en", ENGLISH_BODY)
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    page_path = client.get("/fundamentals/rag-engineer", params={"locale": "en"})

    assert page_path.status_code == 404


def test_goal_with_no_edition_is_absent(
    client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    _write_edition(root, "rag-engineer", "en", "---\ntitle: blank\n---\n\n")
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    blank = client.get("/fundamentals/rag-engineer/guide", params={"locale": "en"})
    assert blank.status_code == 404
    assert blank.json()["detail"] == "fundamentals guide not found"

    missing = client.get("/fundamentals/llm-evals/guide", params={"locale": "pt-BR"})
    assert missing.status_code == 404
    assert missing.json()["detail"] == "fundamentals guide not found"


def test_unauthenticated_read_is_rejected(
    raw_client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    _write_edition(root, "rag-engineer", "en", ENGLISH_BODY)
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    denied = raw_client.get("/fundamentals/rag-engineer/guide", params={"locale": "en"})

    assert denied.status_code == 401
    assert denied.json()["detail"] == "Missing or invalid Authorization Bearer token"


def test_paywall_does_not_block_the_guide(
    raw_client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    _write_edition(root, "rag-engineer", "en", ENGLISH_BODY)
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    external_id = f"fundamentals-paywall-{uuid.uuid4().hex[:8]}"
    minted = raw_client.post("/auth/anon/mint", json={"external_id": external_id})
    assert minted.status_code == 200, minted.text
    headers = {"Authorization": f"Bearer {get_auth_provider().mint_email(external_id)}"}
    with SessionLocal() as session:
        row = ensure_user(session, external_id)
        row.membership_label = "external"
        row.membership_entitled = False
        row.billing_entitled = False
        row.stripe_subscription_status = None
        row.lifetime_forge_started_at = datetime.now(UTC)
        session.commit()

    blocked = raw_client.post(
        "/diagnosis",
        json={
            "goal_id": "rag-engineer",
            "motivation": "I want to ship grounded RAG systems in production.",
            "answers": {"level": "beginner"},
        },
        headers=headers,
    )
    assert blocked.status_code == 402, blocked.text
    assert blocked.json()["detail"]["code"] == "paywall"

    found = raw_client.get(
        "/fundamentals/rag-engineer/guide",
        params={"locale": "en"},
        headers=headers,
    )
    assert found.status_code == 200, found.text
    assert found.json()["body_markdown"] == ENGLISH_BODY


def test_published_goals_come_back_in_catalog_order_and_a_goal_with_no_edition_is_absent(
    client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    _write_edition(root, "fine-tuning", "en", "A short fine-tuning guide.\n")
    _write_edition(root, "rag-engineer", "pt-BR", PORTUGUESE_BODY)
    _write_edition(root, "llm-evals", "en", "---\ntitle: blank\n---\n\n")
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    found = client.get("/fundamentals")

    assert found.status_code == 200, found.text
    assert found.json() == {
        "goals": [
            {"goal_id": "rag-engineer"},
            {"goal_id": "fine-tuning"},
        ]
    }


def test_shipped_rag_engineer_guide_serves_published_chapters(client: TestClient) -> None:
    found = client.get("/fundamentals/rag-engineer/guide", params={"locale": "en"})

    assert found.status_code == 200, found.text
    payload = found.json()
    assert payload["goal_id"] == "rag-engineer"
    assert payload["locale"] == "en"
    assert len(payload["sections"]) == 30
    first = payload["sections"][0]
    assert first["id"] == "rag.m01.c01"
    assert first["title"] == "What RAG Solves—and What It Does Not"
    assert first["order"] == 1
    assert first["lab_available"] is True
    assert first["body_markdown"].startswith("# What RAG Solves—and What It Does Not\n")
    assert payload["body_markdown"].startswith("# What RAG Solves—and What It Does Not\n")
    assert "goal_id:" not in payload["body_markdown"]
    assert "id: rag.m01.c01" not in payload["body_markdown"]


def test_shipped_rag_engineer_lab_zip_downloads(client: TestClient) -> None:
    found = client.get("/fundamentals/rag-engineer/sections/rag.m01.c01/lab")

    assert found.status_code == 200, found.text
    assert found.headers["content-type"].startswith("application/zip")
    assert 'filename="career-forge-rag.m01.c01-lab.zip"' in found.headers.get(
        "content-disposition", ""
    )
    assert found.content[:2] == b"PK"


def test_shipped_agent_engineer_lab_directory_downloads_as_zip(
    client: TestClient,
) -> None:
    found = client.get("/fundamentals/agent-engineer/sections/agent.m01.c01/lab")

    assert found.status_code == 200, found.text
    assert found.headers["content-type"].startswith("application/zip")
    assert 'filename="career-forge-agent.m01.c01-lab.zip"' in found.headers.get(
        "content-disposition", ""
    )
    assert found.content[:2] == b"PK"


def test_missing_lab_section_is_404(client: TestClient, monkeypatch, tmp_path) -> None:
    root = tmp_path / "fundamentals"
    goal = root / "rag-engineer"
    section = goal / "sections" / "rag.m01.c01"
    section.mkdir(parents=True)
    (section / "chapter.md").write_text("# Title\n\nBody.\n", encoding="utf-8")
    (goal / "manifest.json").write_text(
        json.dumps(
            {
                "goal_id": "rag-engineer",
                "canonical_source": "chapters",
                "sections": [
                    {
                        "id": "rag.m01.c01",
                        "title": "Title",
                        "order": 1,
                        "module": "rag.m01",
                        "checkpoint_id": "rag.m01",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    missing = client.get("/fundamentals/rag-engineer/sections/rag.m01.c01/lab")
    assert missing.status_code == 404
    assert missing.json()["detail"] == "fundamentals lab not found"

    unknown = client.get("/fundamentals/rag-engineer/sections/not-a-section/lab")
    assert unknown.status_code == 404


def test_shipped_published_goals_follow_catalog_order(client: TestClient) -> None:
    found = client.get("/fundamentals")

    assert found.status_code == 200, found.text
    assert found.json() == {
        "goals": [
            {"goal_id": "rag-engineer"},
            {"goal_id": "agent-engineer"},
            {"goal_id": "llm-evals"},
            {"goal_id": "fine-tuning"},
        ]
    }

    evals = client.get("/fundamentals/llm-evals/guide", params={"locale": "en"})
    assert evals.status_code == 200, evals.text
    assert evals.json()["goal_id"] == "llm-evals"
    assert evals.json()["sections"][0]["id"] == "eval.m01.c01"
    assert evals.json()["body_markdown"].startswith("# Why Evaluate LLM Applications?\n")


def test_shipped_rag_engineer_chapters_win_over_locale_editions(client: TestClient) -> None:
    portuguese = client.get("/fundamentals/rag-engineer/guide", params={"locale": "pt-BR"})
    english = client.get("/fundamentals/rag-engineer/guide", params={"locale": "en"})

    assert portuguese.status_code == 200, portuguese.text
    assert english.status_code == 200, english.text
    pt = portuguese.json()
    en = english.json()
    assert pt["goal_id"] == "rag-engineer"
    assert en["goal_id"] == "rag-engineer"
    assert pt["locale"] == "en"
    assert en["locale"] == "en"
    assert pt["sections"] == en["sections"]
    assert len(en["sections"]) == 30
    assert en["body_markdown"].startswith("# What RAG Solves—and What It Does Not\n")
    assert "goal_id:" not in en["body_markdown"]


def test_locale_edition_is_used_when_manifest_sections_are_missing(
    client: TestClient, monkeypatch, tmp_path
) -> None:
    root = tmp_path / "fundamentals"
    goal = root / "rag-engineer"
    goal.mkdir(parents=True)
    (goal / "en.md").write_text(ENGLISH_BODY, encoding="utf-8")
    (goal / "manifest.json").write_text(
        '{"goal_id":"rag-engineer","canonical_source":"chapters","sections":[]}',
        encoding="utf-8",
    )
    monkeypatch.setenv("FUNDAMENTALS_CONTENT_DIR", str(root))

    found = client.get("/fundamentals/rag-engineer/guide", params={"locale": "en"})

    assert found.status_code == 200, found.text
    assert found.json() == {
        "goal_id": "rag-engineer",
        "locale": "en",
        "body_markdown": ENGLISH_BODY,
        "sections": [],
    }
