"""Privacy regressions found during the LABS01-251 review."""

import io
import runpy
import zipfile
from pathlib import Path
from uuid import uuid4

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.ai.run import GraphRun
from career_forge.auth.providers import get_auth_provider
from career_forge.db.models.diagnosis_session import DiagnosisSessionRecord
from career_forge.db.models.graph_run import GraphRunRecord
from career_forge.db.models.study import ConversationMessage, StudyEvidence
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services.cv_data import remove_cv_data
from career_forge.services.data_export import export_archive
from career_forge.services.sensitive_data import find_sensitive


@pytest.fixture()
def db():
    with SessionLocal() as outer:
        with Session(bind=outer.connection(), join_transaction_mode="create_savepoint") as session:
            yield session


def test_045_preserves_owned_history_without_replaying_it(db: Session) -> None:
    owner = ensure_user(db, str(uuid4()))
    run = GraphRunRecord(
        user_id=owner.external_id, graph_name="mentor", status="completed",
        input={"message": "legacy question", "node_id": "rag-chunking"},
        output={"type": "graph_complete", "output": {"reply": "legacy answer"}},
        error="private failure",
    )
    db.add(run)
    db.flush()
    migration = Path(__file__).parents[1] / "alembic/versions/045_discard_private_text.py"
    steps = runpy.run_path(str(migration))
    with Operations.context(MigrationContext.configure(db.connection())):
        steps["upgrade"]()
        steps["downgrade"]()
        steps["upgrade"]()
    db.refresh(run)
    rows = db.scalars(select(ConversationMessage).where(
        ConversationMessage.user_id == owner.id,
    ).order_by(ConversationMessage.id)).all()
    assert [item.content for item in rows] == ["legacy question", "legacy answer"]
    assert all(item.artifact_id is None and item.skill_node_id == "rag-chunking" for item in rows)
    assert not (run.input or run.output or run.error)


def test_an_old_exchange_can_be_read_but_is_never_remembered(raw_client: TestClient) -> None:
    external_id = f"old-{uuid4()}"
    with SessionLocal() as session:
        owner = ensure_user(session, external_id)
        for role, content in (("user", "old question"), ("assistant", "old answer")):
            session.add(ConversationMessage(
                user_id=owner.id, assistant="tutor", skill_node_id="rag-chunking",
                archived_run_id="run-1", role=role, content=content,
            ))
            session.flush()
        session.commit()
    headers = {"Authorization": f"Bearer {get_auth_provider().mint_email(external_id)}"}
    other = {"Authorization": f"Bearer {get_auth_provider().mint_email(f'other-{uuid4()}')}"}
    (item,) = raw_client.get("/me/conversations", headers=headers).json()["items"]
    assert item["archived"] is True and item["node_id"] == "rag-chunking"
    address = f"/me/conversations/{item['id']}"
    said = raw_client.get(address, headers=headers).json()["messages"]
    assert [turn["content"] for turn in said] == ["old question", "old answer"]
    assert raw_client.get(address, headers=other).status_code == 404
    live = raw_client.get("/tutor/conversation?node_id=rag-chunking", headers=headers)
    assert live.json()["messages"] == []
    assert raw_client.delete(address, headers=headers).status_code == 204
    assert raw_client.get("/me/conversations", headers=headers).json()["items"] == []


def test_removing_cv_also_clears_questions_written_from_it(db: Session) -> None:
    external_id = str(uuid4())
    ensure_user(db, external_id)
    row = DiagnosisSessionRecord(
        user_id=external_id,
        intake={"goal_id": "rag-engineer", "motivation": "Build an assistant for my team."},
        cv_signals={"skills": ["demo"]},
        transcript=[{
            "questions": [{
                "id": "q1", "topic": "ACME work", "rubric_key": "hands_on_proof",
                "question": "What did you ship at ACME?", "example_of_answer": "At ACME I…",
            }],
            "answers": [{"question_id": "q1", "text": "my own words"}],
        }],
    )
    db.add(row)
    db.commit()
    remove_cv_data(db, external_id)
    assert "ACME" not in str(row.transcript)
    assert row.transcript[0]["answers"] == [{"question_id": "q1", "text": "my own words"}]
    assert row.transcript[0]["questions"][0]["question"]


@pytest.mark.parametrize("secret", [
    "cfag_" + "aB3-x_" * 7, "https://labs.example.com/career-forge/resume/" + "aB3-x_" * 7,
])
def test_our_own_keys_are_found(secret: str) -> None:
    assert [item.kind for item in find_sensitive(f"setup {secret} end")] == ["secret"]


def test_removing_cv_keeps_unrelated_interview_notes(db: Session) -> None:
    external_id = str(uuid4())
    ensure_user(db, external_id)
    notes = {"dimensions": {"case": {"note": "unrelated", "evidence": ["kept"]}}}
    empty = DiagnosisSessionRecord(user_id=external_id, cv_signals=None, belief_state=notes)
    attached = DiagnosisSessionRecord(user_id=external_id, cv_signals={"skills": ["demo"]})
    db.add_all([empty, attached])
    db.commit()
    remove_cv_data(db, external_id)
    assert empty.belief_state == notes and empty.cv_signals is None
    assert attached.cv_signals["skills"] == []


def test_export_omits_detected_credentials_in_free_text(db: Session) -> None:
    external_id = str(uuid4())
    owner = ensure_user(db, external_id)
    body = "password=FAKE_PRIVATE_TEST_STRING"
    assert find_sensitive(body)
    db.add(StudyEvidence(user_id=owner.id, skill_node_id="old", kind="code", title="ok", body=body))
    db.commit()
    with zipfile.ZipFile(io.BytesIO(export_archive(db, external_id))) as archive:
        for filename in ["career-forge.json", "career-forge.md"]:
            value = archive.read(filename).decode()
            assert "FAKE_PRIVATE_TEST_STRING" not in value
            assert "password=" in value


def test_private_failure_never_keeps_the_exception_message() -> None:
    run = GraphRun(graph_name="mentor", user_id="private", private=True, error="PRIVATE-DETAIL")
    assert "PRIVATE-DETAIL" not in run.as_stored().model_dump_json()



def test_a_reveal_permission_is_not_valid_after_an_edit(db: Session) -> None:
    from datetime import timedelta

    from career_forge.errors import ConflictError
    from career_forge.schemas.study import EvidencePick
    from career_forge.services.shared_evidence import pick_evidence

    user = ensure_user(db, str(uuid4()))
    row = StudyEvidence(user_id=user.id, skill_node_id="old", kind="code", body="private")
    db.add(row)
    db.flush()
    pick = EvidencePick(evidence_ids=[row.id], reveal_ids=[row.id])
    for stale in ({}, {row.id: row.updated_at - timedelta(seconds=1)}):
        with pytest.raises(ConflictError):
            pick_evidence(db, pick, StudyEvidence.user_id == user.id, reviewed_at=stale)
