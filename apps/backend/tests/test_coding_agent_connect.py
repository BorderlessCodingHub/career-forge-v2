"""Coding agent connect — the visit a Coding agent opens (ADR-011 amendment).

Seam: public HTTP. The Coding agent claims a name and receives a visit that
does not carry the claim it keeps.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.db.models.coding_agent_connect import CodingAgentConnect
from career_forge.db.session import SessionLocal


@pytest.fixture(autouse=True)
def _clear_connects() -> None:
    yield
    with SessionLocal() as session:
        session.execute(delete(CodingAgentConnect))
        session.commit()


def test_a_coding_agent_opens_a_visit_under_a_name_it_claims(raw_client: TestClient) -> None:
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    assert body["name"] == "Cursor"
    assert body["visit_path"] == f"/coding-agent/connect/{body['id']}"
    assert body["claim"]
    assert body["claim"] not in body["visit_path"]
    assert "secret" not in body
    assert "cfag_" not in opened.text
