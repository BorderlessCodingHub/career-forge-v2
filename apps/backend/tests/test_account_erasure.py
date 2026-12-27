"""What a closed account can still do, and what is left of it (LABS01-251)."""

from datetime import datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

import career_forge.db.models  # noqa: F401 -- every table, for the coverage check
import career_forge.services.otp as otp_service
from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings
from career_forge.db.base import Base
from career_forge.db.models.user import User
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services import account_erasure
from career_forge.services.account_erasure import complete_request


@pytest.fixture
def closed(raw_client: TestClient) -> tuple[str, str, dict[str, str]]:
    """A learner whose confirmed request was processed: id, old email, old session."""
    external_id = f"closed-{uuid4()}"
    email = f"{external_id}@example.com"
    with SessionLocal() as db:
        ensure_user(db, external_id).email = email
        db.commit()
    headers = {"Authorization": f"Bearer {get_auth_provider().mint_email(external_id)}"}
    asked = raw_client.post(
        "/me/privacy/deletion-request", headers=headers, json={"confirm": True},
    ).json()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.external_id == external_id))
        complete_request(db, user.id, datetime.fromisoformat(asked["deletion_requested_at"]))
        db.commit()
    return external_id, email, headers


def _is_new_and_open(client: TestClient, external_id: str, closed_id: str, email: str) -> None:
    assert external_id != closed_id
    headers = {"Authorization": f"Bearer {get_auth_provider().mint_email(external_id)}"}
    assert client.get("/me/profile", headers=headers).status_code == 200
    with SessionLocal() as db:
        owner = db.scalar(select(User).where(User.email == email))
        assert owner.external_id == external_id
        assert db.scalar(select(User.email).where(User.external_id == closed_id)) is None


def test_signing_in_again_opens_a_new_account(
    raw_client: TestClient, monkeypatch: pytest.MonkeyPatch, closed: tuple,
) -> None:
    closed_id, email, headers = closed
    monkeypatch.setattr(otp_service, "_generate_otp_code", lambda: "424242")
    raw_client.post("/auth/otp/request", json={"email": email})
    verified = raw_client.post(
        "/auth/otp/verify",
        headers=headers,
        json={"email": email, "code": "424242", "external_id": closed_id},
    )
    assert verified.status_code == 200, verified.text
    _is_new_and_open(raw_client, verified.json()["external_id"], closed_id, email)


def test_the_pilot_list_opens_a_new_account_and_keeps_the_receipt(
    raw_client: TestClient, monkeypatch: pytest.MonkeyPatch, closed: tuple,
) -> None:
    from career_forge.db.models.billing_pilot_email import BillingPilotEmail

    closed_id, email, headers = closed
    monkeypatch.setattr(settings, "identity_method", "pilot_enter")
    receipt = raw_client.get("/me/privacy", headers=headers)
    assert receipt.status_code == 200, receipt.text
    assert receipt.json()["deletion_completed_at"]
    with SessionLocal() as db:
        db.add(BillingPilotEmail(email=email))
        db.commit()
    entered = raw_client.post("/auth/pilot/enter", json={"email": email, "external_id": closed_id})
    assert entered.status_code == 200, entered.text
    _is_new_and_open(raw_client, entered.json()["external_id"], closed_id, email)


def test_an_anonymous_token_is_never_for_a_closed_account(
    raw_client: TestClient, closed: tuple,
) -> None:
    minted = raw_client.post("/auth/anon/mint", json={"external_id": closed[0]})
    assert minted.json()["external_id"] != closed[0]


def test_a_closed_account_can_sign_out(raw_client: TestClient, closed: tuple) -> None:
    headers = closed[2]
    refused = raw_client.get("/auth/session", headers=headers)
    assert (refused.status_code, refused.json()["detail"]["code"]) == (403, "account_closed")
    assert raw_client.post("/auth/sign-out", headers=headers).status_code == 204
    assert raw_client.get("/me/privacy", headers=headers).status_code == 401


def test_every_table_with_a_learner_is_erased_or_kept_on_purpose() -> None:
    # Money, and who looked at what. The deletion screen names both.
    kept = {"billing_customers", "operator_access_audit"}
    owned = {
        table.name
        for table in Base.metadata.tables.values()
        if table.name != "users"
        and ("user_id" in table.columns or "external_id" in table.columns or "credential_id" in table.columns)
    }
    assert owned - account_erasure.ERASED_TABLES == kept & owned


def test_the_operator_sees_which_requests_wait(raw_client: TestClient, closed: tuple) -> None:
    waiting = f"waiting-{uuid4()}"
    with SessionLocal() as db:
        ensure_user(db, waiting)
        db.commit()
    headers = {"Authorization": f"Bearer {get_auth_provider().mint_email(waiting)}"}
    raw_client.post("/me/privacy/deletion-request", headers=headers, json={"confirm": True})
    with SessionLocal() as db:
        listed = {user_id for user_id, _ in account_erasure.waiting_requests(db)}
        ids = dict(db.execute(
            select(User.external_id, User.id).where(User.external_id.in_([waiting, closed[0]])),
        ).all())
    assert ids[waiting] in listed
    assert ids[closed[0]] not in listed
