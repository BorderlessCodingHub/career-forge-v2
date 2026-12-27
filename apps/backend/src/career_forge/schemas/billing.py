"""What the subscription screen shows (LABS01-251)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Plan = Literal["free", "base", "psp", "individual"]


class Price(BaseModel):
    """In the currency's smallest unit, as Stripe keeps it."""

    amount: int
    currency: str
    interval: str | None = None


class Subscription(BaseModel):
    status: str
    renews_at: datetime | None = None
    ends_at: datetime | None = None
    card_last4: str | None = None


class Receipt(BaseModel):
    paid_at: datetime
    amount: int
    currency: str
    url: str | None = None


class BillingSummary(BaseModel):
    plan: Plan
    used: int
    # None: this plan has no ceiling of its own.
    limit: int | None
    # Whether a new Roadmap is allowed now, by the rule the forge applies.
    can_create: bool
    checkout_available: bool
    # She has a subscription that Stripe's portal can open.
    portal_available: bool
    price: Price | None = None
    subscription: Subscription | None = None
    receipts: list[Receipt] = []
    # Stripe did not answer. The quota above still holds.
    payment_data_failed: bool = False
