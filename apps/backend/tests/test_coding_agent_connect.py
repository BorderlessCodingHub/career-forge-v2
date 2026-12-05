"""Coding agent connect — the visit a Coding agent opens (ADR-011 amendment).

Seam: public HTTP. The Coding agent claims a name and receives a visit that
does not carry the claim it keeps.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from career_forge.auth.providers import get_auth_provider
from career_forge.db.models.coding_agent_connect import CodingAgentConnect
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services.career_forge_password import hash_password


@pytest.fixture(autouse=True)
def _clear_connects() -> None:
    yield
    with SessionLocal() as session:
        session.execute(delete(CodingAgentConnect))
        session.execute(delete(LearnerAgentCredential))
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


def _learner(external_id: str, *, email: str, password: str | None = None) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        user.email = email
        user.email_confirmed_at = datetime.now(UTC)
        user.password_hash = hash_password(password) if password else None
        session.commit()
    return get_auth_provider().mint_email(external_id)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _browser(token: str, device: str) -> dict[str, str]:
    return {**_auth(token), "X-Career-Forge-Browser": device}


def test_a_learner_with_email_identity_sees_her_email_on_the_visit(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-email", email="ana-connect@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    visit_id = opened.json()["id"]

    seen = raw_client.get(f"/me/agent-connects/{visit_id}", headers=_auth(token))
    assert seen.status_code == 200, seen.text
    assert seen.json() == {
        "id": visit_id,
        "name": "Cursor",
        "email": "ana-connect@example.com",
        "adding_another": False,
    }
    assert opened.json()["claim"] not in seen.text
    assert "cfag_" not in seen.text


def test_allow_ends_on_a_confirmation_that_names_the_agent_and_the_email(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-allow", email="ana-allow@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()

    allowed = raw_client.post(
        f"/me/agent-connects/{body['id']}/allow",
        headers=_browser(token, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json() == {"name": "Cursor", "email": "ana-allow@example.com"}
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    assert body["claim"] not in allowed.text


def test_the_secret_is_delivered_only_to_the_coding_agent_that_opened_the_visit(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-secret", email="ana-secret@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    allowed = raw_client.post(
        f"/me/agent-connects/{body['id']}/allow",
        headers=_browser(token, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text
    assert "cfag_" not in allowed.text

    other = raw_client.post("/agent/connect", json={"name": "Someone else"})
    assert other.status_code == 200, other.text
    stolen = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(other.json()["claim"]),
    )
    assert stolen.status_code == 401
    assert "cfag_" not in stolen.text

    collected = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 200, collected.text
    secret = collected.json()["secret"]
    assert secret.startswith("cfag_")
    assert collected.json()["name"] == "Cursor"
    assert secret not in allowed.text

    identity = raw_client.get("/agent/credential", headers=_auth(secret))
    assert identity.status_code == 200, identity.text
    assert identity.json()["name"] == "Cursor"


def test_a_copied_access_jwt_cannot_collect_the_secret(raw_client: TestClient) -> None:
    token = _learner(
        "user-connect-copied-jwt",
        email="ana-copied@example.com",
        password="correct-horse",
    )
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    allowed = raw_client.post(
        f"/me/agent-connects/{body['id']}/allow",
        headers=_browser(token, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text

    polled = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(token),
    )
    assert polled.status_code == 401
    assert "cfag_" not in polled.text

    created = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Cursor", "password": "correct-horse"},
    )
    assert created.status_code != 200
    assert "cfag_" not in created.text

    coded = raw_client.post(
        "/me/agent-credentials",
        headers=_auth(token),
        json={"name": "Again", "code": "445566"},
    )
    assert coded.status_code != 200
    assert "cfag_" not in coded.text

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert [item["name"] for item in listed.json()["credentials"]] == ["Cursor"]
    assert "secret" not in listed.text
    assert "cfag_" not in listed.text

    collected = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 200, collected.text
    assert collected.json()["secret"].startswith("cfag_")
    assert collected.json()["secret"] not in polled.text
    assert collected.json()["secret"] not in created.text
    assert collected.json()["secret"] not in coded.text


def test_a_visit_opened_with_no_email_identity_continues_after_she_signs_in(
    raw_client: TestClient,
) -> None:
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    visit_id = opened.json()["id"]

    missing = raw_client.get(f"/me/agent-connects/{visit_id}")
    assert missing.status_code == 401
    assert "cfag_" not in missing.text

    with SessionLocal() as session:
        ensure_user(session, "user-connect-anon")
        session.commit()
    anonymous = get_auth_provider().mint_anonymous("user-connect-anon")
    still_out = raw_client.get(
        f"/me/agent-connects/{visit_id}",
        headers=_auth(anonymous),
    )
    assert still_out.status_code == 403
    assert "cfag_" not in still_out.text

    token = _learner("user-connect-later", email="ana-later@example.com")
    seen = raw_client.get(f"/me/agent-connects/{visit_id}", headers=_auth(token))
    assert seen.status_code == 200, seen.text
    assert seen.json() == {
        "id": visit_id,
        "name": "Cursor",
        "email": "ana-later@example.com",
        "adding_another": False,
    }
    assert opened.json()["claim"] not in seen.text
    assert "cfag_" not in seen.text


def test_sign_out_during_the_visit_leaves_it_open_for_the_email_she_signs_in_with(
    raw_client: TestClient,
) -> None:
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    visit_id = body["id"]

    first = _learner("user-connect-first", email="connect-first@example.com")
    seen = raw_client.get(f"/me/agent-connects/{visit_id}", headers=_auth(first))
    assert seen.status_code == 200, seen.text
    assert seen.json()["email"] == "connect-first@example.com"

    signed_out = raw_client.post("/auth/sign-out", headers=_auth(first))
    assert signed_out.status_code == 204
    revoked = raw_client.get(f"/me/agent-connects/{visit_id}", headers=_auth(first))
    assert revoked.status_code == 401
    assert "cfag_" not in revoked.text

    second = _learner("user-connect-second", email="bia-now@example.com")
    still = raw_client.get(f"/me/agent-connects/{visit_id}", headers=_auth(second))
    assert still.status_code == 200, still.text
    assert still.json() == {
        "id": visit_id,
        "name": "Cursor",
        "email": "bia-now@example.com",
        "adding_another": False,
    }

    allowed = raw_client.post(
        f"/me/agent-connects/{visit_id}/allow",
        headers=_browser(second, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json() == {"name": "Cursor", "email": "bia-now@example.com"}
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    assert body["claim"] not in allowed.text

    signed_out_again = raw_client.post("/auth/sign-out", headers=_auth(second))
    assert signed_out_again.status_code == 204
    copied = raw_client.get(f"/agent/connect/{visit_id}", headers=_auth(second))
    assert copied.status_code == 401
    assert "cfag_" not in copied.text

    collected = raw_client.get(
        f"/agent/connect/{visit_id}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 200, collected.text
    secret = collected.json()["secret"]
    assert secret.startswith("cfag_")
    assert collected.json()["name"] == "Cursor"
    assert secret not in allowed.text
    assert secret not in still.text
    assert secret not in copied.text

    identity = raw_client.get("/agent/credential", headers=_auth(secret))
    assert identity.status_code == 200, identity.text
    assert identity.json()["name"] == "Cursor"

    fresh = _learner("user-connect-second", email="bia-now@example.com")
    hers = raw_client.get("/me/agent-credentials", headers=_auth(fresh))
    assert hers.status_code == 200, hers.text
    assert [item["name"] for item in hers.json()["credentials"]] == ["Cursor"]
    assert "cfag_" not in hers.text

    first_again = _learner("user-connect-first", email="connect-first@example.com")
    theirs = raw_client.get("/me/agent-credentials", headers=_auth(first_again))
    assert theirs.status_code == 200, theirs.text
    assert theirs.json()["credentials"] == []


def test_when_the_claimed_name_is_already_granted_the_visit_says_she_is_adding_another(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-another", email="ana-another@example.com")
    first = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert first.status_code == 200, first.text
    allowed = raw_client.post(
        f"/me/agent-connects/{first.json()['id']}/allow",
        headers=_browser(token, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text

    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    seen = raw_client.get(
        f"/me/agent-connects/{opened.json()['id']}",
        headers=_auth(token),
    )
    assert seen.status_code == 200, seen.text
    assert seen.json()["name"] == "Cursor"
    assert seen.json()["email"] == "ana-another@example.com"
    assert seen.json()["adding_another"] is True
    assert "cfag_" not in seen.text
    assert first.json()["claim"] not in seen.text

    other = raw_client.post("/agent/connect", json={"name": "Claude Code"})
    assert other.status_code == 200, other.text
    different = raw_client.get(
        f"/me/agent-connects/{other.json()['id']}",
        headers=_auth(token),
    )
    assert different.status_code == 200, different.text
    assert different.json()["name"] == "Claude Code"
    assert different.json()["adding_another"] is False

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    revoked = raw_client.delete(
        f"/me/agent-credentials/{listed.json()['credentials'][0]['id']}",
        headers=_auth(token),
    )
    assert revoked.status_code == 204, revoked.text
    again = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert again.status_code == 200, again.text
    after_revoke = raw_client.get(
        f"/me/agent-connects/{again.json()['id']}",
        headers=_auth(token),
    )
    assert after_revoke.status_code == 200, after_revoke.text
    assert after_revoke.json()["adding_another"] is False
    assert "cfag_" not in after_revoke.text


def test_a_second_allow_creates_another_learner_agent_credential(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-second-allow", email="ana-second@example.com")

    def allow_named(name: str) -> str:
        opened = raw_client.post("/agent/connect", json={"name": name})
        assert opened.status_code == 200, opened.text
        body = opened.json()
        allowed = raw_client.post(
            f"/me/agent-connects/{body['id']}/allow",
            headers=_browser(token, "this-page"),
        )
        assert allowed.status_code == 200, allowed.text
        assert allowed.json() == {"name": name, "email": "ana-second@example.com"}
        assert "secret" not in allowed.json()
        assert "cfag_" not in allowed.text
        assert body["claim"] not in allowed.text
        collected = raw_client.get(
            f"/agent/connect/{body['id']}",
            headers=_auth(body["claim"]),
        )
        assert collected.status_code == 200, collected.text
        secret = collected.json()["secret"]
        assert secret.startswith("cfag_")
        assert collected.json()["name"] == name
        assert secret not in allowed.text
        return secret

    first_secret = allow_named("Cursor")
    second_secret = allow_named("Cursor")
    assert first_secret != second_secret

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    rows = listed.json()["credentials"]
    assert [row["name"] for row in rows] == ["Cursor", "Cursor"]
    assert rows[0]["id"] != rows[1]["id"]
    assert rows[0]["created_at"] != rows[1]["created_at"]
    assert "secret" not in listed.text
    assert "cfag_" not in listed.text

    for secret in (first_secret, second_secret):
        identity = raw_client.get("/agent/credential", headers=_auth(secret))
        assert identity.status_code == 200, identity.text
        assert identity.json()["name"] == "Cursor"


def test_refusing_the_visit_grants_nothing_and_the_coding_agent_starts_again(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-refuse", email="ana-refuse@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    visit_id = body["id"]

    refused = raw_client.post(
        f"/me/agent-connects/{visit_id}/refuse",
        headers=_auth(token),
    )
    assert refused.status_code == 200, refused.text
    assert refused.json() == {"name": "Cursor", "email": "ana-refuse@example.com"}
    assert "secret" not in refused.json()
    assert "cfag_" not in refused.text
    assert body["claim"] not in refused.text

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert listed.json()["credentials"] == []
    assert "cfag_" not in listed.text

    collected = raw_client.get(
        f"/agent/connect/{visit_id}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 410, collected.text
    assert collected.json()["detail"] == "Start the Coding agent connect again."
    assert "cfag_" not in collected.text

    later = raw_client.post(
        f"/me/agent-connects/{visit_id}/allow",
        headers=_auth(token),
    )
    assert later.status_code == 410, later.text
    assert "cfag_" not in later.text
    still_empty = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert still_empty.status_code == 200, still_empty.text
    assert still_empty.json()["credentials"] == []

    again = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert again.status_code == 200, again.text
    fresh = again.json()
    assert fresh["id"] != visit_id
    allowed = raw_client.post(
        f"/me/agent-connects/{fresh['id']}/allow",
        headers=_browser(token, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    stolen = raw_client.get(
        f"/agent/connect/{fresh['id']}",
        headers=_auth(body["claim"]),
    )
    assert stolen.status_code == 401
    assert "cfag_" not in stolen.text
    delivered = raw_client.get(
        f"/agent/connect/{fresh['id']}",
        headers=_auth(fresh["claim"]),
    )
    assert delivered.status_code == 200, delivered.text
    secret = delivered.json()["secret"]
    assert secret.startswith("cfag_")
    assert secret not in allowed.text
    assert secret not in refused.text
    dead = raw_client.get(f"/agent/connect/{visit_id}", headers=_auth(body["claim"]))
    assert dead.status_code == 410
    assert secret not in dead.text


def test_leaving_the_visit_grants_nothing_and_the_coding_agent_starts_again(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-leave", email="ana-leave@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    visit_id = body["id"]

    left = raw_client.post(
        f"/me/agent-connects/{visit_id}/leave",
        headers=_auth(token),
    )
    assert left.status_code == 200, left.text
    assert left.json() == {"name": "Cursor", "email": "ana-leave@example.com"}
    assert "secret" not in left.json()
    assert "cfag_" not in left.text
    assert body["claim"] not in left.text

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert listed.json()["credentials"] == []
    assert "cfag_" not in listed.text

    collected = raw_client.get(
        f"/agent/connect/{visit_id}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 410, collected.text
    assert collected.json()["detail"] == "Start the Coding agent connect again."
    assert "cfag_" not in collected.text

    later = raw_client.post(
        f"/me/agent-connects/{visit_id}/allow",
        headers=_auth(token),
    )
    assert later.status_code == 410, later.text
    assert "cfag_" not in later.text
    still_empty = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert still_empty.status_code == 200, still_empty.text
    assert still_empty.json()["credentials"] == []

    again = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert again.status_code == 200, again.text
    fresh = again.json()
    allowed = raw_client.post(
        f"/me/agent-connects/{fresh['id']}/allow",
        headers=_browser(token, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text
    assert "cfag_" not in allowed.text
    delivered = raw_client.get(
        f"/agent/connect/{fresh['id']}",
        headers=_auth(fresh["claim"]),
    )
    assert delivered.status_code == 200, delivered.text
    secret = delivered.json()["secret"]
    assert secret.startswith("cfag_")
    assert secret not in allowed.text
    assert secret not in left.text
    old_claim = raw_client.get(
        f"/agent/connect/{fresh['id']}",
        headers=_auth(body["claim"]),
    )
    assert old_claim.status_code == 401
    assert secret not in old_claim.text
    dead = raw_client.get(f"/agent/connect/{visit_id}", headers=_auth(body["claim"]))
    assert dead.status_code == 410
    assert secret not in dead.text


def test_opening_the_link_on_another_device_grants_nothing_and_the_coding_agent_starts_again(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-device", email="ana-device@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    visit_id = body["id"]

    opened_here = raw_client.get(
        f"/me/agent-connects/{visit_id}",
        headers=_browser(token, "device-a"),
    )
    assert opened_here.status_code == 200, opened_here.text
    assert opened_here.json()["email"] == "ana-device@example.com"
    assert opened_here.json()["name"] == "Cursor"
    assert "cfag_" not in opened_here.text

    other = raw_client.get(
        f"/me/agent-connects/{visit_id}",
        headers=_browser(token, "device-b"),
    )
    assert other.status_code == 410, other.text
    assert other.json()["detail"] == "Start the Coding agent connect again."
    assert "cfag_" not in other.text
    assert body["claim"] not in other.text

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert listed.json()["credentials"] == []

    later = raw_client.post(
        f"/me/agent-connects/{visit_id}/allow",
        headers=_browser(token, "device-a"),
    )
    assert later.status_code == 410, later.text
    assert "cfag_" not in later.text
    still_empty = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert still_empty.json()["credentials"] == []

    collected = raw_client.get(
        f"/agent/connect/{visit_id}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 410, collected.text
    assert collected.json()["detail"] == "Start the Coding agent connect again."
    assert "cfag_" not in collected.text

    direct = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert direct.status_code == 200, direct.text
    direct_body = direct.json()
    seen = raw_client.get(
        f"/me/agent-connects/{direct_body['id']}",
        headers=_browser(token, "device-a"),
    )
    assert seen.status_code == 200, seen.text
    other_allow = raw_client.post(
        f"/me/agent-connects/{direct_body['id']}/allow",
        headers=_browser(token, "device-b"),
    )
    assert other_allow.status_code == 410, other_allow.text
    assert "cfag_" not in other_allow.text
    after_other = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert after_other.json()["credentials"] == []
    direct_agent = raw_client.get(
        f"/agent/connect/{direct_body['id']}",
        headers=_auth(direct_body["claim"]),
    )
    assert direct_agent.status_code == 410
    assert "cfag_" not in direct_agent.text

    again = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert again.status_code == 200, again.text
    fresh = again.json()
    ready = raw_client.get(
        f"/me/agent-connects/{fresh['id']}",
        headers=_browser(token, "device-a"),
    )
    assert ready.status_code == 200, ready.text
    allowed = raw_client.post(
        f"/me/agent-connects/{fresh['id']}/allow",
        headers=_browser(token, "device-a"),
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json() == {"name": "Cursor", "email": "ana-device@example.com"}
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    stolen = raw_client.get(
        f"/agent/connect/{fresh['id']}",
        headers=_auth(body["claim"]),
    )
    assert stolen.status_code == 401
    assert "cfag_" not in stolen.text
    delivered = raw_client.get(
        f"/agent/connect/{fresh['id']}",
        headers=_auth(fresh["claim"]),
    )
    assert delivered.status_code == 200, delivered.text
    secret = delivered.json()["secret"]
    assert secret.startswith("cfag_")
    assert secret not in allowed.text
    assert secret not in other.text
    assert secret not in other_allow.text
    assert secret not in ready.text


def test_allow_without_the_owning_browser_grants_nothing_and_the_coding_agent_starts_again(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-no-browser", email="ana-nobrowser@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    visit_id = body["id"]

    owned = raw_client.get(
        f"/me/agent-connects/{visit_id}",
        headers=_browser(token, "device-a"),
    )
    assert owned.status_code == 200, owned.text

    omitted = raw_client.post(
        f"/me/agent-connects/{visit_id}/allow",
        headers=_auth(token),
    )
    assert omitted.status_code == 410, omitted.text
    assert omitted.json()["detail"] == "Start the Coding agent connect again."
    assert "cfag_" not in omitted.text
    assert body["claim"] not in omitted.text

    listed = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert listed.status_code == 200, listed.text
    assert listed.json()["credentials"] == []

    collected = raw_client.get(
        f"/agent/connect/{visit_id}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 410, collected.text
    assert "cfag_" not in collected.text

    bare = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert bare.status_code == 200, bare.text
    bare_body = bare.json()
    no_browser = raw_client.post(
        f"/me/agent-connects/{bare_body['id']}/allow",
        headers=_auth(token),
    )
    assert no_browser.status_code == 410, no_browser.text
    assert "cfag_" not in no_browser.text
    still_empty = raw_client.get("/me/agent-credentials", headers=_auth(token))
    assert still_empty.json()["credentials"] == []
    bare_agent = raw_client.get(
        f"/agent/connect/{bare_body['id']}",
        headers=_auth(bare_body["claim"]),
    )
    assert bare_agent.status_code == 410
    assert "cfag_" not in bare_agent.text

    again = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert again.status_code == 200, again.text
    fresh = again.json()
    ready = raw_client.get(
        f"/me/agent-connects/{fresh['id']}",
        headers=_browser(token, "device-a"),
    )
    assert ready.status_code == 200, ready.text
    allowed = raw_client.post(
        f"/me/agent-connects/{fresh['id']}/allow",
        headers=_browser(token, "device-a"),
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json() == {"name": "Cursor", "email": "ana-nobrowser@example.com"}
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    delivered = raw_client.get(
        f"/agent/connect/{fresh['id']}",
        headers=_auth(fresh["claim"]),
    )
    assert delivered.status_code == 200, delivered.text
    secret = delivered.json()["secret"]
    assert secret.startswith("cfag_")
    assert secret not in allowed.text
    assert secret not in omitted.text
    assert secret not in no_browser.text
    assert secret not in ready.text


def test_the_connect_does_not_store_the_raw_learner_agent_secret(
    raw_client: TestClient,
) -> None:
    token = _learner("user-connect-sealed", email="ana-sealed@example.com")
    opened = raw_client.post("/agent/connect", json={"name": "Cursor"})
    assert opened.status_code == 200, opened.text
    body = opened.json()
    allowed = raw_client.post(
        f"/me/agent-connects/{body['id']}/allow",
        headers=_browser(token, "this-page"),
    )
    assert allowed.status_code == 200, allowed.text
    assert "secret" not in allowed.json()
    assert "cfag_" not in allowed.text
    assert body["claim"] not in allowed.text

    with SessionLocal() as session:
        row = session.get(CodingAgentConnect, uuid.UUID(body["id"]))
        assert row is not None and row.pending_secret and row.credential_id is not None
        stored = row.pending_secret
        credential = session.get(LearnerAgentCredential, row.credential_id)
        assert credential is not None
        stored_hash = credential.secret_hash

    assert not stored.startswith("cfag_")
    collected = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(body["claim"]),
    )
    assert collected.status_code == 200, collected.text
    secret = collected.json()["secret"]
    assert secret.startswith("cfag_")
    assert secret not in stored
    assert secret not in stored_hash
    assert stored_hash != secret
    assert secret not in allowed.text

    sealed_as_credential = raw_client.get("/agent/credential", headers=_auth(stored))
    assert sealed_as_credential.status_code == 401
    assert secret not in sealed_as_credential.text

    identity = raw_client.get("/agent/credential", headers=_auth(secret))
    assert identity.status_code == 200, identity.text
    assert identity.json()["name"] == "Cursor"

    again = raw_client.get(
        f"/agent/connect/{body['id']}",
        headers=_auth(body["claim"]),
    )
    assert again.status_code == 401
    assert secret not in again.text

    with SessionLocal() as session:
        row = session.get(CodingAgentConnect, uuid.UUID(body["id"]))
        assert row is not None
        assert row.pending_secret is None
