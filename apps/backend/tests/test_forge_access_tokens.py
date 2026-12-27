"""HTTP tests — share / resume deep-links (CAR-27)."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from career_forge.auth.jwt_tokens import decode_token
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.forge_access_token import ROLE_RESUME, ROLE_SHARE, ForgeAccessToken
from career_forge.db.models.user_skill_node import UserSkillNode as UserSkillNodeRow
from career_forge.db.repositories.user import get_by_external_id
from career_forge.db.session import SessionLocal
from career_forge.schemas.common import Priority, SkillStatus, UserSkillNode
from career_forge.services.forge_persistence import persist_graph_ready


def _auth_headers(raw_client: TestClient, external_id: str) -> dict[str, str]:
    res = raw_client.post("/auth/anon/mint", json={"external_id": external_id})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _nodes(prefix: str, mastery: int = 20) -> list[dict]:
    return [
        UserSkillNode(
            node_id=f"{prefix}-a",
            title=f"{prefix} A",
            status=SkillStatus.RECOMENDADO,
            mastery_score=mastery,
            priority=Priority.HIGH,
            rationale="r",
            prerequisites=[],
            key_concepts=[],
            tasks=[{"title": "t", "outcome": "o", "evidence_prompt": "e"}],
            references=[],
        ).model_dump(mode="json"),
    ]


def _persist(user: str, run_id: str, goal: str = "rag-engineer"):
    return persist_graph_ready(
        user,
        {"type": "graph_ready", "graph": _nodes(run_id, mastery=30)},
        graph_run_id=run_id,
        goal_id=goal,
    )


def _active_shares(raw_client: TestClient, headers: dict[str, str], public_id) -> list[dict]:
    listed = raw_client.get("/me/shares", headers=headers)
    assert listed.status_code == 200, listed.text
    return [
        item for item in listed.json()["items"] if item["forge_public_id"] == str(public_id)
    ]


def test_mint_share_requires_bearer(raw_client: TestClient) -> None:
    artifact = _persist("share-auth-user", "run-share-auth")
    assert artifact is not None
    res = raw_client.post(f"/me/forges/{artifact.public_id}/share")
    assert res.status_code == 401


def _approved(client: TestClient, path: str, *, headers=None, params=None, **options):
    """Every disclosure in these expiry fixtures must match its approved preview."""
    preview = client.get(f"{path}-preview", headers=headers, params=params)
    assert preview.status_code == 200
    return client.post(
        path, headers=headers, params=params,
        json={**options, "preview_version": preview.json()["version"]},
    )


def test_share_defaults_to_seven_days(raw_client: TestClient) -> None:
    owner = "share-default-user"
    artifact = _persist(owner, "run-share-default")
    headers = _auth_headers(raw_client, owner)

    mint = _approved(raw_client, f"/me/forges/{artifact.public_id}/share", headers=headers)
    assert mint.status_code == 200, mint.text
    data = mint.json()
    assert datetime.fromisoformat(data["expires_at"]) - datetime.fromisoformat(
        data["created_at"]
    ) == timedelta(days=7)


@pytest.mark.parametrize("days", [1, 7, 30])
def test_share_owner_chooses_expiry(raw_client: TestClient, days: int) -> None:
    owner = "share-ttl-user"
    artifact = _persist(owner, "run-share-ttl")
    mint = _approved(
        raw_client, f"/me/forges/{artifact.public_id}/share",
        headers=_auth_headers(raw_client, owner),
        expires_in_days=days,
    )
    assert mint.status_code == 200, mint.text
    data = mint.json()
    assert datetime.fromisoformat(data["expires_at"]) - datetime.fromisoformat(
        data["created_at"]
    ) == timedelta(days=days)


@pytest.mark.parametrize("days", [None, True, "7", 0, 2, 31])
def test_share_rejects_invalid_expiry(raw_client: TestClient, days: object) -> None:
    owner = "share-invalid-ttl-user"
    artifact = _persist(owner, "run-share-invalid-ttl")
    response = raw_client.post(
        f"/me/forges/{artifact.public_id}/share",
        headers=_auth_headers(raw_client, owner),
        json={"expires_in_days": days},
    )
    assert response.status_code == 422


def test_share_stops_working_at_expiry(
    raw_client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner = "share-expiry-user"
    artifact = _persist(owner, "run-share-expiry")
    mint = _approved(
        raw_client, f"/me/forges/{artifact.public_id}/share",
        headers=_auth_headers(raw_client, owner),
        expires_in_days=1,
    ).json()
    path = f"/public/share/{mint['token']}"
    assert raw_client.get(path).status_code == 200

    class Deadline(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime.fromisoformat(mint["expires_at"]).astimezone(tz)

    monkeypatch.setattr("career_forge.services.forge_access_tokens.datetime", Deadline)
    assert raw_client.get(path).status_code == 404


def test_share_is_read_only_and_public(raw_client: TestClient) -> None:
    owner = "share-owner-user"
    artifact = _persist(owner, "run-share-ro")
    assert artifact is not None
    headers = _auth_headers(raw_client, owner)

    mint = _approved(raw_client, f"/me/forges/{artifact.public_id}/share", headers=headers)
    assert mint.status_code == 200, mint.text
    token = mint.json()["token"]
    path = mint.json()["path"]
    assert path == f"/share/{token}"

    # Guest (no Bearer) can read snapshot via API (app deep-link stays /share/…).
    api_path = f"/public/share/{token}"
    shared = raw_client.get(api_path)
    assert shared.status_code == 200, shared.text
    assert shared.headers.get("Cache-Control") == "private, no-store"
    body = shared.json()
    assert body["nodes"]
    assert body["nodes"][0]["node_id"] == "run-share-ro-a"

    # Guest JWT unchanged — share does not mint owner session.
    guest = "share-guest-user"
    guest_headers = _auth_headers(raw_client, guest)
    guest_before = guest_headers["Authorization"]
    shared2 = raw_client.get(api_path, headers=guest_headers)
    assert shared2.status_code == 200
    # Still authenticated as guest afterward.
    me = raw_client.get("/me/forges", headers={"Authorization": guest_before})
    assert me.status_code == 200
    assert me.json()["items"] == []


def _approve_all(owner: str) -> None:
    """Approve every Node of the open Roadmap."""
    with SessionLocal() as session:
        user = get_by_external_id(session, owner)
        active = select(ForgeArtifact.id).where(
            ForgeArtifact.user_id == user.id, ForgeArtifact.is_active.is_(True),
        )
        for row in session.scalars(
            select(UserSkillNodeRow).where(UserSkillNodeRow.artifact_id.in_(active)),
        ):
            row.status = SkillStatus.APROVADO.value
        session.commit()


def test_share_keeps_only_the_roadmap_at_issuance(client: TestClient) -> None:
    owner = "share-frozen-user"
    other = _persist(owner, "run-share-other")
    artifact = _persist(owner, "run-share-frozen")
    path = f"/me/forges/{artifact.public_id}/share"
    params = {"user_id": owner}
    first = _approved(client, path, params=params).json()["token"]

    _approve_all(owner)
    switch = client.post(f"/me/forges/{other.public_id}/open", params=params)
    assert switch.status_code == 200
    second = _approved(client, path, params=params).json()["token"]

    assert client.get(f"/public/share/{second}").json()["nodes"][0]["status"] == "aprovado"
    assert client.get(f"/public/share/{first}").json()["nodes"][0]["status"] == "recomendado"


def test_share_of_the_active_roadmap_includes_a_fresh_approval(client: TestClient) -> None:
    owner = f"share-live-{secrets.token_hex(6)}"
    artifact = _persist(owner, f"run-{owner}")
    params = {"user_id": owner}
    _approve_all(owner)

    root = f"/me/forges/{artifact.public_id}"
    preview = client.get(f"{root}/share-preview", params=params)
    assert preview.status_code == 200, preview.text
    assert [node["status"] for node in preview.json()["nodes"]] == ["aprovado"]
    token = _approved(client, f"{root}/share", params=params).json()["token"]
    seen = preview.json()
    assert seen.pop("version")
    assert client.get(f"/public/share/{token}").json() == seen


def test_preview_is_private_and_uses_the_title_the_learner_chose(raw_client: TestClient) -> None:
    owner = f"share-title-{secrets.token_hex(6)}"
    artifact = _persist(owner, f"run-{owner}")
    headers = _auth_headers(raw_client, owner)
    root = f"/me/forges/{artifact.public_id}"
    default = raw_client.get(f"{root}/share-preview", headers=headers).json()
    assert default["track"]["title"] != artifact.title
    raw_client.patch(root, headers=headers, json={"title": "Minha transição"})

    preview = raw_client.get(f"{root}/share-preview", headers=headers).json()
    assert preview["track"]["title"] == "Minha transição"
    assert preview["nodes"][0]["tasks"] == []
    token = _approved(raw_client, f"{root}/share", headers=headers).json()["token"]
    # A later rename stays out of a link already approved.
    raw_client.patch(root, headers=headers, json={"title": "Outro nome"})
    assert preview.pop("version")
    assert raw_client.get(f"/public/share/{token}").json() == preview
    assert raw_client.get(f"{root}/share-preview").status_code == 401
    other = _auth_headers(raw_client, "share-preview-outsider")
    assert raw_client.get(f"{root}/share-preview", headers=other).status_code == 404


def test_revoking_a_trail_also_closes_its_expired_links(raw_client: TestClient) -> None:
    owner = f"share-expired-{secrets.token_hex(6)}"
    artifact = _persist(owner, f"run-{owner}")
    headers = _auth_headers(raw_client, owner)
    root = f"/me/forges/{artifact.public_id}"
    share_id = _approved(raw_client, f"{root}/share", headers=headers).json()["id"]
    with SessionLocal() as session:
        session.get(ForgeAccessToken, share_id).expires_at = datetime.now(UTC) - timedelta(days=1)
        session.commit()
    assert raw_client.post(f"{root}/share/revoke", headers=headers).json() == {"revoked": 1}
    with SessionLocal() as session:
        assert session.get(ForgeAccessToken, share_id).revoked_at is not None


def test_share_only_discloses_map_titles_and_approvals(raw_client: TestClient) -> None:
    owner = "private-owner"
    graph = _nodes("public-skill", mastery=63)
    graph[0].update(
        status=SkillStatus.REVISAR,
        rationale="private feedback",
        prerequisites=["private-prerequisite"],
        tasks=[{"title": "private task", "outcome": "private outcome", "evidence_prompt": "private rubric"}],
        references=[{"title": "private reference", "url": "https://private.example"}],
    )
    artifact = persist_graph_ready(
        owner, {"type": "graph_ready", "graph": graph},
        graph_run_id="private-run", goal_id="rag-engineer",
    )
    mint = _approved(
        raw_client, f"/me/forges/{artifact.public_id}/share", headers=_auth_headers(raw_client, owner),
    ).json()
    shared = raw_client.get(f"/public/share/{mint['token']}")
    assert shared.status_code == 200
    assert "private" not in shared.text
    node = shared.json()["nodes"][0]
    assert node["title"] == "public-skill A"
    assert node["status"] == "recomendado"
    assert node["mastery_score"] == 0
    assert node["priority"] is None
    assert node["tasks"] == node["references"] == []
    assert node["checklist_completed"] == node["checklist_total"] == 0


def test_legacy_share_only_exposes_sanitized_migration_snapshot(raw_client: TestClient) -> None:
    owner = "share-legacy-owner"
    artifact = _persist(owner, "run-share-current")
    headers = _auth_headers(raw_client, owner)
    root = f"/me/forges/{artifact.public_id}"
    raw_client.post(f"{root}/share/revoke", headers=headers)
    token = secrets.token_urlsafe(32)
    # Seed the frozen pre-042 data format. Current API calls cannot issue legacy links.
    with SessionLocal() as session:
        session.add(ForgeAccessToken(
            role=ROLE_SHARE,
            artifact_id=artifact.id,
            token_hash=hashlib.sha256(token.encode()).hexdigest(),
            legacy_share=True,
            expires_at=datetime.now(UTC) + timedelta(days=30),
            shared_snapshot={"goal_id": "rag-engineer", "snapshot": _nodes("old-skill")},
        ))
        session.commit()

    listed = _active_shares(raw_client, headers, artifact.public_id)
    assert len(listed) == 1 and listed[0]["is_legacy"] is True
    shared = raw_client.get(f"/public/share/{token}")
    assert shared.status_code == 200
    node = shared.json()["nodes"][0]
    assert node["title"] == "old-skill A"
    assert node["rationale"] is None
    assert node["mastery_score"] == 0
    assert node["tasks"] == []


def test_deletion_request_blocks_and_revokes_share_and_resume(client: TestClient) -> None:
    owner = f"share-delete-{secrets.token_hex(6)}"
    artifact = _persist(owner, f"run-{owner}")
    params = {"user_id": owner}
    root = f"/me/forges/{artifact.public_id}"
    resume = client.post(f"{root}/resume", params=params).json()["token"]
    result = client.post("/me/privacy/deletion-request", params=params, json={"confirm": True})
    assert result.status_code == 200, result.text
    for kind in ("share", "resume"):
        denied = client.post(f"{root}/{kind}", params=params)
        assert denied.status_code == 403
        assert denied.json()["detail"]["code"] == "account_deletion_pending"
    assert client.post(f"/public/resume/{resume}").status_code == 404


def test_share_cross_user_mint_forbidden(raw_client: TestClient) -> None:
    artifact = _persist("share-owner-b", "run-share-x")
    assert artifact is not None
    other = _auth_headers(raw_client, "share-other-b")
    res = raw_client.post(f"/me/forges/{artifact.public_id}/share", headers=other)
    assert res.status_code == 404


def test_only_owner_lists_active_share_metadata(raw_client: TestClient) -> None:
    owner = "share-list-user"
    first = _persist(owner, "run-share-list")
    second = _persist(owner, "run-share-list-other")
    headers = _auth_headers(raw_client, owner)
    other = _auth_headers(raw_client, "share-list-other")
    root = f"/me/forges/{first.public_id}"
    raw_client.post(f"{root}/share/revoke", headers=headers)
    _approved(raw_client, f"/me/forges/{second.public_id}/share", headers=headers)
    raw_client.post(f"{root}/resume", headers=headers)
    mint = _approved(raw_client, f"{root}/share", headers=headers).json()

    assert raw_client.get("/me/shares").status_code == 401
    assert raw_client.get("/me/shares", headers=other).json() == {"items": []}
    assert _active_shares(raw_client, headers, second.public_id)
    assert _active_shares(raw_client, headers, first.public_id) == [
        {
            "id": mint["id"],
            "forge_public_id": str(first.public_id),
            "forge_title": first.title,
            "created_at": mint["created_at"],
            "expires_at": mint["expires_at"],
            "is_legacy": False,
            "evidence_count": 0,
        }
    ]


def test_only_owner_can_revoke_one_share_of_the_correct_artifact(raw_client: TestClient) -> None:
    owner = "share-individual-user"
    artifact = _persist(owner, "run-share-individual")
    another = _persist(owner, "run-share-another")
    root = f"/me/forges/{artifact.public_id}"
    headers = _auth_headers(raw_client, owner)
    outsider = _auth_headers(raw_client, "share-individual-outsider")
    raw_client.post(f"{root}/share/revoke", headers=headers)
    link = _approved(raw_client, f"{root}/share", headers=headers).json()
    keep = _approved(raw_client, f"{root}/share", headers=headers).json()
    revoke_path = f"{root}/shares/{link['id']}"
    wrong_artifact = f"/me/forges/{another.public_id}/shares/{link['id']}"

    assert raw_client.delete(revoke_path).status_code == 401
    assert raw_client.delete(revoke_path, headers=outsider).status_code == 404
    assert raw_client.delete(wrong_artifact, headers=headers).status_code == 404
    assert raw_client.get(f"/public/share/{link['token']}").status_code == 200
    assert raw_client.delete(revoke_path, headers=headers).json() == {"revoked": 1}
    assert raw_client.delete(revoke_path, headers=headers).status_code == 404
    assert raw_client.get(f"/public/share/{link['token']}").status_code == 404
    assert raw_client.get(f"/public/share/{keep['token']}").status_code == 200
    items = _active_shares(raw_client, headers, artifact.public_id)
    assert [item["id"] for item in items] == [keep["id"]]


def test_revoke_share_then_404(raw_client: TestClient) -> None:
    owner = "share-revoke-user"
    artifact = _persist(owner, "run-share-revoke")
    assert artifact is not None
    headers = _auth_headers(raw_client, owner)

    mint = _approved(raw_client, f"/me/forges/{artifact.public_id}/share", headers=headers)
    assert mint.status_code == 200
    token = mint.json()["token"]

    revoke = raw_client.post(
        f"/me/forges/{artifact.public_id}/share/revoke",
        headers=headers,
    )
    assert revoke.status_code == 200
    assert revoke.json()["revoked"] >= 1

    res = raw_client.get(f"/public/share/{token}")
    assert res.status_code == 404


def test_resume_sets_owner_jwt_single_use(raw_client: TestClient) -> None:
    owner = "resume-owner-user"
    artifact = _persist(owner, "run-resume-once")
    assert artifact is not None
    headers = _auth_headers(raw_client, owner)

    mint = raw_client.post(f"/me/forges/{artifact.public_id}/resume", headers=headers)
    assert mint.status_code == 200, mint.text
    token = mint.json()["token"]
    path = mint.json()["path"]
    assert path == f"/resume/{token}"
    api_path = f"/public/resume/{token}"

    first = raw_client.post(api_path)
    assert first.status_code == 200, first.text
    data = first.json()
    assert data["external_id"] == owner
    assert data["token_type"] == "bearer"
    assert "access_token" not in data
    cookie = first.cookies.get("cf_email_session")
    assert cookie
    claims = decode_token(cookie)
    assert claims["sub"] == owner

    # Owner can list forges with adopted token.
    adopted = {"Authorization": f"Bearer {cookie}"}
    listed = raw_client.get("/me/forges", headers=adopted)
    assert listed.status_code == 200
    assert len(listed.json()["items"]) == 1

    second = raw_client.post(api_path)
    assert second.status_code == 410


def test_resume_expired_fails(raw_client: TestClient) -> None:
    owner = "resume-expired-user"
    artifact = _persist(owner, "run-resume-exp")
    assert artifact is not None
    headers = _auth_headers(raw_client, owner)

    mint = raw_client.post(f"/me/forges/{artifact.public_id}/resume", headers=headers)
    assert mint.status_code == 200
    token = mint.json()["token"]

    with SessionLocal() as session:
        rows = list(
            session.scalars(
                select(ForgeAccessToken).where(ForgeAccessToken.role == ROLE_RESUME),
            ),
        )
        assert rows
        # Force-expire all resume rows so the minted token is gone.
        for row in rows:
            row.expires_at = datetime.now(UTC) - timedelta(hours=1)
        session.commit()

    res = raw_client.post(f"/public/resume/{token}")
    assert res.status_code == 410


def test_resume_unknown_token_404(raw_client: TestClient) -> None:
    res = raw_client.post("/public/resume/not-a-real-token-value")
    assert res.status_code == 404
