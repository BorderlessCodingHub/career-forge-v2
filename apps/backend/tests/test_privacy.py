"""Privacy settings are private and require explicit, revocable consent."""

from hashlib import sha256
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

from career_forge.auth.providers import get_auth_provider
from career_forge.db.models.forge_access_token import ForgeAccessToken
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal


def _owner() -> tuple[str, dict[str, str]]:
    owner = f"privacy-{uuid4()}"
    with SessionLocal() as session:
        user = ensure_user(session, owner)
        user.email = f"{owner}@example.com"
        session.commit()
    return owner, {"Authorization": f"Bearer {get_auth_provider().mint_email(owner)}"}


def test_existing_account_has_no_implicit_consent(raw_client: TestClient) -> None:
    _, headers = _owner()
    result = raw_client.get("/me/privacy", headers=headers)
    assert result.status_code == 200, result.text
    assert result.json() == {
        "study_reminders": False,
        "reminder_schedule": None,
        "deletion_requested_at": None,
        "deletion_completed_at": None,
        "deletion_within_days": None,
        "backups_kept_days": None,
    }
    assert raw_client.get("/me/privacy").status_code == 401


def test_consent_is_explicit_private_and_can_be_withdrawn(raw_client: TestClient) -> None:
    _, owner = _owner()
    _, other = _owner()
    for invalid in ({"study_reminders": "false"}, {"study_reminders": True, "user_id": "someone"}):
        assert raw_client.patch("/me/privacy", headers=owner, json=invalid).status_code == 422
    for choice in (True, False):
        saved = raw_client.patch("/me/privacy", headers=owner, json={"study_reminders": choice})
        assert saved.status_code == 200, saved.text
        assert raw_client.get("/me/privacy", headers=owner).json()["study_reminders"] is choice
        assert raw_client.get("/me/privacy", headers=other).json()["study_reminders"] is False


def test_confirmation_pauses_all_disclosures_for_requesting_owner(raw_client: TestClient) -> None:
    owner_id, headers = _owner()
    _, other = _owner()
    token = uuid4().hex
    artifact = ForgeArtifact(
        title="Private", graph_run_id=str(uuid4()), snapshot=[], goal_id="rag-engineer"
    )
    with SessionLocal() as session:
        user = ensure_user(session, owner_id)
        user.study_reminders_consent_at = datetime.now(UTC)
        artifact.user_id = user.id
        user_agent = LearnerAgentCredential(user_id=user.id, name="Test", secret_hash=uuid4().hex)
        session.add_all([artifact, user_agent])
        session.flush()
        share = ForgeAccessToken(
            role="share", artifact_id=artifact.id, token_hash=sha256(token.encode()).hexdigest(),
            shared_snapshot={"track": {"id": "track", "title": "Track"}, "nodes": [], "categories": []},
            expires_at=datetime.now(UTC) + timedelta(days=1),
        )
        session.add(share)
        session.commit()

    shared = f"/public/share/{token}"
    assert raw_client.get(shared).status_code == 200
    assert raw_client.get("/me/agent-credentials", headers=headers).json()["credentials"]
    path = "/me/privacy/deletion-request"
    assert raw_client.post(path, headers=headers, json={"confirm": False}).status_code == 422
    assert raw_client.get("/me/privacy", headers=headers).json()["study_reminders"] is True
    result = raw_client.post(path, headers=headers, json={"confirm": True})
    assert result.status_code == 200, result.text
    pending = result.json()
    assert pending["deletion_requested_at"] and pending["study_reminders"] is False
    assert raw_client.get("/me/privacy", headers=headers).json() == pending
    assert raw_client.post(path, headers=headers, json={"confirm": True}).json() == pending
    assert raw_client.get("/me/privacy", headers=other).json()["deletion_requested_at"] is None
    assert raw_client.get("/me/agent-credentials", headers=headers).json()["credentials"] == []
    assert raw_client.get(shared).status_code == 404
    assert raw_client.patch(
        "/me/privacy", headers=headers, json={"study_reminders": True}
    ).status_code == 409


def test_pending_deletion_cannot_be_undone_by_a_new_external_grant(raw_client: TestClient) -> None:
    _, owner = _owner()
    result = raw_client.post("/me/privacy/deletion-request", headers=owner, json={"confirm": True})
    assert result.status_code == 200
    denied = raw_client.post("/me/agent-credentials", headers=owner, json={"name": "Test"})
    assert denied.status_code == 403
    assert raw_client.get("/me/agent-credentials", headers=owner).json() == {"credentials": []}


def test_only_confirmed_owner_can_reach_erasure_and_see_a_receipt(raw_client: TestClient) -> None:
    import pytest

    from career_forge.db.models.study import StudyEvidence
    from career_forge.services.account_erasure import complete_request
    from career_forge.errors import ConflictError

    owner, headers = _owner()
    other, other_headers = _owner()
    with SessionLocal() as db:
        user = ensure_user(db, owner)
        untouched = ensure_user(db, other)
        for member in (user, untouched):
            db.add(StudyEvidence(
                user_id=member.id, skill_node_id="test", kind="code", body="private",
            ))
        db.commit()
        key = user.id
        with pytest.raises(ConflictError):
            complete_request(db, key, datetime.now(UTC))
        db.rollback()
    pending = raw_client.post(
        "/me/privacy/deletion-request", headers=headers, json={"confirm": True},
    ).json()
    requested = datetime.fromisoformat(pending["deletion_requested_at"])
    with SessionLocal() as db:
        with pytest.raises(ConflictError):
            complete_request(db, key, requested + timedelta(days=1))
        db.rollback()
        completed = complete_request(db, key, requested)
        db.commit()
        assert complete_request(db, key, requested) == completed
        assert db.query(StudyEvidence).filter_by(user_id=key).count() == 0
        assert db.query(StudyEvidence).filter_by(user_id=ensure_user(db, other).id).count() == 1
        closed = ensure_user(db, owner)
        assert not (closed.email or closed.password_hash or closed.phone)
    receipt = raw_client.get("/me/privacy", headers=headers).json()
    assert datetime.fromisoformat(receipt["deletion_completed_at"]) == completed
    assert raw_client.get("/me/privacy", headers=other_headers).json()["deletion_completed_at"] is None
    assert raw_client.get("/me/export", headers=headers).status_code == 403
