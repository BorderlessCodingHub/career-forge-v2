"""Profile, reminder days and subscription summary (LABS01-251)."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings
from career_forge.db.models.profile import Profile
from career_forge.db.models.user import User
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.ai.graphs.diagnosis import build_diagnosis_response
from career_forge.schemas.diagnosis import DiagnosisRequest
from career_forge.services import billing_summary
from career_forge.services.account_erasure import complete_request
from career_forge.services.data_export import _profile
from career_forge.services.entitlement import ForgeHistory
from career_forge.services.stripe_billing import set_stripe_client

SCHEDULE = {"days": [4, 0, 4], "time": "19:30", "timezone": "America/Sao_Paulo"}


def _learner(**fields: object) -> tuple[str, dict[str, str]]:
    owner = f"account-{uuid4()}"
    with SessionLocal() as session:
        user = ensure_user(session, owner)
        user.email = f"{owner}@example.com"
        for name, value in fields.items():
            setattr(user, name, value)
        session.commit()
    return owner, {"Authorization": f"Bearer {get_auth_provider().mint_email(owner)}"}


def _confirm(raw_client: TestClient, owner: str, headers: dict[str, str]) -> dict:
    diagnosis = build_diagnosis_response(
        DiagnosisRequest(goal_id="rag-engineer", motivation="I want to ship grounded RAG.", answers={"level": "beginner"}),
    ).model_dump(mode="json")
    body = {
        "user_id": owner, "diagnosis": diagnosis, "goal_id": "rag-engineer",
        "motivation": "I want to ship grounded RAG.", "years_xp": "0-1", "weekly_hours": 4, "answers": {"q": "a"},
    }
    saved = raw_client.post("/diagnosis/confirm", headers=headers, json=body)
    assert saved.status_code == 200, saved.text
    return raw_client.get("/me/profile", headers=headers).json()


def test_without_a_diagnosis_only_the_name_changes(raw_client: TestClient) -> None:
    _, headers = _learner()
    _, other = _learner()
    saved = raw_client.patch("/me/profile", headers=headers, json={"display_name": "  Ana Ribeiro "})
    assert saved.json()["display_name"] == "Ana Ribeiro"
    assert raw_client.get("/me/profile", headers=other).json()["display_name"] is None
    for refused, status in (
        ({"weekly_hours": 5}, 409), ({"display_name": " "}, 422), ({"display_name": None}, 422),
        ({"email": "x@example.com"}, 422), ({"display_name": "a" * 46}, 422),
    ):
        assert raw_client.patch("/me/profile", headers=headers, json=refused).status_code == status
    assert raw_client.patch("/me/profile", json={"display_name": "Eve"}).status_code == 401


def test_her_answers_change_in_the_confirmed_diagnosis(raw_client: TestClient) -> None:
    owner, headers = _learner()
    before = _confirm(raw_client, owner, headers)
    saved = raw_client.patch(
        "/me/profile", headers=headers,
        json={"motivation": "Lead a RAG team.", "years_xp": "3-5", "weekly_hours": 10},
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["intake"] == {
        **before["intake"], "motivation": "Lead a RAG team.", "years_xp": "3-5", "weekly_hours": 10,
    }
    assert saved.json()["diagnosis"] == before["diagnosis"]


def test_a_diagnosis_from_the_first_version_can_be_changed(raw_client: TestClient) -> None:
    owner, headers = _learner()
    before = _confirm(raw_client, owner, headers)
    with SessionLocal() as session:
        profile = session.query(Profile).join(User).filter(User.external_id == owner).one()
        profile.diagnosis = profile.diagnosis["diagnosis"]
        session.commit()
    saved = raw_client.patch("/me/profile", headers=headers, json={"weekly_hours": 6}).json()
    assert saved["intake"]["weekly_hours"] == 6
    assert saved["diagnosis"] == before["diagnosis"]


def test_reminder_days_are_kept_exported_and_erased(raw_client: TestClient) -> None:
    owner, headers = _learner()

    def save(**body: object) -> dict:
        result = raw_client.patch("/me/privacy", headers=headers, json=body)
        assert result.status_code == 200, result.text
        return result.json()

    expected = {"days": [0, 4], "time": "19:30:00", "timezone": "America/Sao_Paulo"}
    # Choosing a day is not permission to send.
    off = save(study_reminders=False, reminder_schedule=SCHEDULE)
    assert (off["study_reminders"], off["reminder_schedule"]) == (False, expected)
    assert save(study_reminders=True)["reminder_schedule"] == expected
    for change in (
        {"days": []}, {"days": [7]}, {"days": [True]}, {"time": "25:00"}, {"time": "19:30Z"},
        {"timezone": "Mars/Base"}, {"timezone": "../etc/passwd"}, {"extra": 1},
    ):
        body = {"study_reminders": True, "reminder_schedule": {**SCHEDULE, **change}}
        assert raw_client.patch("/me/privacy", headers=headers, json=body).status_code == 422, change
    only_days = {"reminder_schedule": SCHEDULE}
    # Left out, the consent stays as it is.
    assert save(**only_days)["study_reminders"] is True
    save(study_reminders=False)
    assert save(**only_days)["study_reminders"] is False
    save(study_reminders=True)
    assert raw_client.patch("/me/privacy", headers=headers, json={}).status_code == 422

    with SessionLocal() as session:
        user = ensure_user(session, owner)
        assert _profile(session, user)["reminder_schedule"] == {**expected, "time": "19:30"}
        given = user.study_reminders_consent_at
    save(study_reminders=True, reminder_schedule=SCHEDULE)
    with SessionLocal() as session:
        # Changing the time does not move the date she agreed.
        assert ensure_user(session, owner).study_reminders_consent_at == given
    raw_client.post("/me/privacy/deletion-request", headers=headers, json={"confirm": True})
    with SessionLocal() as session:
        user = ensure_user(session, owner)
        complete_request(session, user.id, user.deletion_requested_at)
        session.commit()
        assert (user.reminder_days, user.reminder_time, user.reminder_timezone) == (None, None, None)
    _, fresh = _learner(reminder_days=[1], reminder_time=datetime(2026, 1, 1, 8).time(), reminder_timezone="UTC")
    body = {"study_reminders": False, "reminder_schedule": None}
    assert raw_client.patch("/me/privacy", headers=fresh, json=body).json()["reminder_schedule"] is None


class _Stripe:
    down = False

    def read_subscription(self, subscription_id: str) -> dict:
        if self.down:
            raise OSError("stripe HTTP 500")
        assert subscription_id == "sub_1"
        return {
            "status": "active",
            "cancel_at_period_end": False,
            "default_payment_method": {"card": {"last4": "4242"}},
            "items": {"data": [{"current_period_end": 1800000000, "price": self.read_price()}]},
        }

    def read_price(self) -> dict:
        if self.down:
            raise OSError("stripe HTTP 500")
        return {"unit_amount": 700, "currency": "usd", "recurring": {"interval": "month"}}

    def list_paid_invoices(self, customer_id: str) -> list[dict]:
        assert customer_id == "cus_1"
        return [
            {"amount_paid": 700, "currency": "usd", "hosted_invoice_url": "https://invoice.stripe.com/i/1",
             "status_transitions": {"paid_at": 1790000000}},
            {"amount_paid": 0, "currency": "usd", "created": 1780000000},
        ]


@pytest.fixture
def stripe(monkeypatch: pytest.MonkeyPatch) -> _Stripe:
    for name in ("stripe_secret_key", "stripe_webhook_secret", "stripe_price_id"):
        monkeypatch.setattr(settings, name, "test")
    client = _Stripe()
    set_stripe_client(client)  # type: ignore[arg-type]
    yield client
    set_stripe_client(None)


@pytest.mark.parametrize(
    ("fields", "history", "expected"),
    [
        ({}, ForgeHistory(), ("free", 0, 1, False)),
        ({}, ForgeHistory(external_start=True), ("free", 1, 1, True)),
        ({"membership_label": "base", "membership_entitled": True},
         ForgeHistory(completed_any=True, completed_this_utc_month=1), ("base", 1, 2, False)),
        ({"membership_label": "psp", "membership_entitled": True},
         ForgeHistory(completed_any=True, completed_this_utc_month=3), ("psp", 2, 2, False)),
        ({"membership_label": "base", "membership_entitled": False},
         ForgeHistory(completed_any=True), ("free", 1, 1, True)),
        ({"billing_entitled": True}, ForgeHistory(completed_any=True), ("individual", 1, None, False)),
    ],
)
def test_the_summary_follows_the_forge_rules(
    raw_client: TestClient, stripe: _Stripe, monkeypatch: pytest.MonkeyPatch,
    fields: dict, history: ForgeHistory, expected: tuple,
) -> None:
    for module in (billing_summary, billing_summary.current_entitlement.__globals__):
        if isinstance(module, dict):
            monkeypatch.setitem(module, "forge_history_for", lambda user: history)
        else:
            monkeypatch.setattr(module, "forge_history_for", lambda user: history)
    _, headers = _learner(**fields)
    body = raw_client.get("/billing/summary", headers=headers).json()
    assert (body["plan"], body["used"], body["limit"], body["checkout_available"]) == expected
    assert body["can_create"] is (body["limit"] is None or body["used"] < body["limit"])
    # The price is for who may still subscribe.
    assert (body["price"] is not None) is (body["plan"] == "free")


def test_a_subscriber_sees_renewal_card_and_receipts(raw_client: TestClient, stripe: _Stripe) -> None:
    _, headers = _learner(
        billing_entitled=True, stripe_customer_id="cus_1", stripe_subscription_id="sub_1",
        stripe_subscription_status="active",
    )
    body = raw_client.get("/billing/summary", headers=headers).json()
    assert body["price"] == {"amount": 700, "currency": "usd", "interval": "month"}
    assert body["subscription"]["card_last4"] == "4242"
    renews = datetime.fromisoformat(body["subscription"]["renews_at"])
    assert renews == datetime.fromtimestamp(1800000000, UTC)
    assert [row["amount"] for row in body["receipts"]] == [700]
    assert body["portal_available"] is True

    stripe.down = True
    body = raw_client.get("/billing/summary", headers=headers).json()
    assert body["payment_data_failed"] is True
    assert (body["plan"], body["subscription"], body["receipts"]) == ("individual", None, [])


def test_a_member_who_still_pays_sees_the_payment(raw_client: TestClient, stripe: _Stripe) -> None:
    _, headers = _learner(
        membership_label="base", membership_entitled=True, billing_entitled=True,
        stripe_customer_id="cus_1", stripe_subscription_id="sub_1", stripe_subscription_status="active",
    )
    body = raw_client.get("/billing/summary", headers=headers).json()
    assert (body["plan"], body["limit"], body["portal_available"]) == ("base", 2, True)
    assert body["subscription"]["renews_at"] and body["receipts"]


def test_a_cancelled_subscription_shows_when_it_ends() -> None:
    row = {**_Stripe().read_subscription("sub_1"), "cancel_at_period_end": True}
    found = billing_summary._subscription(row)
    assert (found.renews_at, found.ends_at) == (None, datetime.fromtimestamp(1800000000, UTC))


def test_without_stripe_there_is_only_the_quota(
    raw_client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "stripe_secret_key", "")
    _, headers = _learner(stripe_customer_id="cus_1")
    body = raw_client.get("/billing/summary", headers=headers).json()
    assert (body["price"], body["subscription"], body["receipts"]) == (None, None, [])
    assert (body["portal_available"], body["checkout_available"]) == (False, False)
    assert raw_client.get("/billing/summary").status_code == 401
