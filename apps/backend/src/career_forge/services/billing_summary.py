"""Plan, quota and what Stripe says about the payment (LABS01-251).

The quota comes from the same rules that allow a forge. Nothing here changes them.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import NotFoundError
from career_forge.schemas.billing import BillingSummary, Plan, Price, Receipt, Subscription
from career_forge.services.entitlement import (
    INCLUDED_MONTHLY_COMPLETED_FORGES,
    current_entitlement,
    forge_history_for,
    stripe_configured,
)
from career_forge.services.stripe_billing import get_stripe_client

logger = logging.getLogger(__name__)


def _moment(value: Any) -> datetime | None:
    return datetime.fromtimestamp(value, UTC) if isinstance(value, int) else None


def _first_item(subscription: dict[str, Any]) -> dict[str, Any]:
    items = (subscription.get("items") or {}).get("data") or [{}]
    return items[0]


def _price(row: dict[str, Any]) -> Price | None:
    amount, currency = row.get("unit_amount"), row.get("currency")
    if not isinstance(amount, int) or not isinstance(currency, str):
        return None
    interval = (row.get("recurring") or {}).get("interval")
    return Price(amount=amount, currency=currency, interval=interval)


def _subscription(row: dict[str, Any]) -> Subscription:
    # Newer Stripe versions keep the period on the item.
    period_end = _moment(row.get("current_period_end") or _first_item(row).get("current_period_end"))
    ends_at = _moment(row.get("cancel_at"))
    if ends_at is None and row.get("cancel_at_period_end"):
        ends_at = period_end
    method = row.get("default_payment_method")
    card = method.get("card") if isinstance(method, dict) else None
    return Subscription(
        status=str(row.get("status") or ""),
        renews_at=None if ends_at else period_end,
        ends_at=ends_at,
        card_last4=(card or {}).get("last4"),
    )


def _receipts(rows: list[dict[str, Any]]) -> list[Receipt]:
    return [
        Receipt(
            paid_at=paid_at,
            amount=row["amount_paid"],
            currency=row["currency"],
            url=row.get("hosted_invoice_url"),
        )
        for row in rows
        if (paid_at := _moment((row.get("status_transitions") or {}).get("paid_at") or row.get("created")))
        and row.get("amount_paid")
    ]


def read_summary(session: Session, external_id: str) -> BillingSummary:
    user = get_by_external_id(session, external_id)
    if user is None:
        raise NotFoundError("Learner not found")
    decision = current_entitlement(session, user)
    history = forge_history_for(user)
    plan: Plan = "free"
    used, limit = int(history.lifetime_spent), 1
    if decision.membership_entitled and decision.membership_label in ("base", "psp"):
        plan = "base" if decision.membership_label == "base" else "psp"
        limit = INCLUDED_MONTHLY_COMPLETED_FORGES
        used = min(history.completed_this_utc_month, limit)
    elif decision.billing_entitled:
        plan, limit = "individual", None

    configured = stripe_configured()
    summary = BillingSummary(
        plan=plan,
        used=used,
        limit=limit,
        can_create=decision.allowed,
        checkout_available=configured and not decision.allowed and decision.reason == "paywall",
        portal_available=configured and bool(user.stripe_customer_id),
    )
    # Borderless access does not end a subscription she already pays for.
    if not configured or (plan in ("base", "psp") and not decision.billing_entitled):
        return summary
    customer, subscription = user.stripe_customer_id, user.stripe_subscription_id
    # Stripe can be slow. Do not hold a database connection while it answers.
    session.rollback()
    client = get_stripe_client()
    try:
        if decision.billing_entitled and subscription:
            row = client.read_subscription(subscription)
            summary.subscription = _subscription(row)
            summary.price = _price(_first_item(row).get("price") or {})
        elif plan == "free":
            summary.price = _price(client.read_price())
        if customer:
            summary.receipts = _receipts(client.list_paid_invoices(customer))
    except (OSError, ValueError, KeyError):
        logger.warning("stripe did not answer the billing summary", exc_info=True)
        summary.payment_data_failed = True
    return summary
