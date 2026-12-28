"""Continuity email — one accepted send per quiet stretch (CAR-123).

Billing email is a different track and does not read or write this state.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, replace
from datetime import UTC, datetime, time, timedelta
from typing import Protocol
from urllib.parse import urlencode
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import exists, or_, select
from sqlalchemy.orm import Session

from career_forge.config import settings
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.services.learner_letter_url import learner_letter_url
from career_forge.services.learner_mail import (
    continuity_idle_letter,
    continuity_node_letter,
)
from career_forge.db.models.user import User
from career_forge.db.models.user_skill_node import UserSkillNode
from career_forge.db.repositories.user import get_by_external_id
from career_forge.services.roadmap.progression import next_node

logger = logging.getLogger(__name__)

QUIET_STRETCH = timedelta(hours=168)
# The sweep runs every hour, so a time close to midnight is still served after it.
SWEEP_EVERY = timedelta(hours=1)


@dataclass(frozen=True)
class SpineNode:
    node_id: str
    title: str
    status: str


@dataclass(frozen=True)
class SendWindow:
    """The days, 0 is Monday, and the local time she chose for a reminder."""

    days: tuple[int, ...]
    time: time
    timezone: str

    def is_open(self, now: datetime) -> bool:
        local = now.astimezone(ZoneInfo(self.timezone)).replace(tzinfo=None)
        for day in (local.date(), local.date() - timedelta(days=1)):
            opens = datetime.combine(day, self.time)
            midnight = datetime.combine(day, time.min) + timedelta(days=1)
            if day.weekday() in self.days and opens <= local < max(midnight, opens + SWEEP_EVERY):
                return True
        return False


@dataclass(frozen=True)
class Stretch:
    presence_at: datetime | None
    accepted_presence_at: datetime | None
    email: str | None
    has_roadmap: bool
    locale: str | None = None
    reminders_allowed: bool = False
    window: SendWindow | None = None


class ContinuityMailer(Protocol):
    def send_continuity(self, *, to_email: str, subject: str, text: str) -> None: ...


def is_due(stretch: Stretch, now: datetime) -> bool:
    if not stretch.reminders_allowed:
        return False
    email = (stretch.email or "").strip()
    if not email or not stretch.has_roadmap or stretch.presence_at is None:
        return False
    if now - stretch.presence_at < QUIET_STRETCH:
        return False
    if stretch.accepted_presence_at == stretch.presence_at:
        return False
    return stretch.window is None or stretch.window.is_open(now)


def continuity_message(
    node: SpineNode | None,
    *,
    frontend_url: str,
    locale: str | None = None,
) -> tuple[str, str, str]:
    """Subject, body, and absolute URL. Copy does not say the learner is behind."""
    if node is None:
        letter_path = "/roadmap?from=continuity"
    else:
        query = urlencode({"from": "continuity", "node": node.node_id})
        letter_path = f"/roadmap?{query}"
    url = learner_letter_url(
        letter_path,
        base=frontend_url,
        mailer_backend=settings.mailer_backend,
    )
    privacy_url = learner_letter_url(
        "/privacy",
        base=frontend_url,
        mailer_backend=settings.mailer_backend,
    )
    if node is None:
        subject, text = continuity_idle_letter(url=url, privacy_url=privacy_url, locale=locale)
        return subject, text, url
    subject, text = continuity_node_letter(
        title=node.title, url=url, privacy_url=privacy_url, locale=locale
    )
    return subject, text, url


def try_send(
    stretch: Stretch,
    node: SpineNode | None,
    mailer: ContinuityMailer,
    *,
    frontend_url: str,
    now: datetime | None = None,
) -> tuple[Stretch, bool]:
    """Send one letter. A rejected send leaves the stretch unspent."""
    if not stretch.reminders_allowed:
        return stretch, False
    if now is not None and not is_due(stretch, now):
        raise ValueError("continuity stretch is not due")
    email = (stretch.email or "").strip()
    try:
        subject, text, _url = continuity_message(
            node,
            frontend_url=frontend_url,
            locale=stretch.locale,
        )
        mailer.send_continuity(to_email=email, subject=subject, text=text)
    except Exception:
        logger.warning("continuity email rejected for %s", email, exc_info=True)
        return stretch, False
    return replace(stretch, accepted_presence_at=stretch.presence_at), True


def record_roadmap_presence(
    session: Session,
    external_id: str,
    *,
    now: datetime | None = None,
) -> None:
    """Mark the learner on an existing Roadmap. Does not send mail."""
    user = get_by_external_id(session, external_id)
    if user is None:
        return
    user.roadmap_presence_at = now or datetime.now(UTC)
    session.commit()


def sweep_continuity_emails(
    session: Session,
    *,
    now: datetime | None = None,
    mailer: ContinuityMailer,
    frontend_url: str | None = None,
) -> int:
    """Send every due letter. One failure does not spend that stretch or stop the rest."""
    moment = now or datetime.now(UTC)
    origin = frontend_url if frontend_url is not None else settings.frontend_url
    sent = 0
    for user_id in _due_user_ids(session, moment):
        try:
            sent += _send_one(session, user_id, moment, mailer, origin)
        except Exception as exc:
            session.rollback()
            logger.error("continuity letter failed for user %s: %s", user_id, type(exc).__name__)
    return sent


def _send_one(
    session: Session, user_id: UUID, now: datetime, mailer: ContinuityMailer, frontend_url: str,
) -> bool:
    # Consent can change after selection. Re-read and lock just this recipient
    # through delivery so a withdrawal and a send cannot race.
    user = session.get(User, user_id, populate_existing=True, with_for_update=True)
    if user is None:
        return False
    stretch = _stretch_for(session, user)
    if not is_due(stretch, now):
        session.rollback()
        return False
    updated, accepted = try_send(
        stretch, _next_node_for(session, user), mailer, frontend_url=frontend_url, now=now,
    )
    if not accepted:
        session.rollback()
        return False
    user.continuity_accepted_presence_at = updated.accepted_presence_at
    session.commit()
    return True


def _due_user_ids(session: Session, now: datetime) -> list[UUID]:
    cutoff = now - QUIET_STRETCH
    has_nodes = exists().where(UserSkillNode.user_id == User.id)
    has_artifact = exists().where(
        ForgeArtifact.user_id == User.id,
        ForgeArtifact.is_active.is_(True),
    )
    rows = session.scalars(
        select(User.id).where(
            User.study_reminders_consent_at.is_not(None),
            User.deletion_requested_at.is_(None),
            User.roadmap_presence_at.is_not(None),
            User.roadmap_presence_at <= cutoff,
            User.email.is_not(None),
            or_(
                User.continuity_accepted_presence_at.is_(None),
                User.continuity_accepted_presence_at.is_distinct_from(
                    User.roadmap_presence_at
                ),
            ),
            or_(has_nodes, has_artifact),
        )
    )
    return list(rows)


def _stretch_for(session: Session, user: User) -> Stretch:
    return Stretch(
        presence_at=user.roadmap_presence_at,
        accepted_presence_at=user.continuity_accepted_presence_at,
        email=user.email,
        has_roadmap=user_has_roadmap(session, user),
        locale=user.ui_locale,
        reminders_allowed=(
            user.study_reminders_consent_at is not None
            and user.deletion_requested_at is None
        ),
        window=(
            SendWindow(tuple(user.reminder_days), user.reminder_time, user.reminder_timezone)
            if user.reminder_days and user.reminder_time and user.reminder_timezone
            else None
        ),
    )


def user_has_roadmap(session: Session, user: User) -> bool:
    node = session.scalar(
        select(UserSkillNode.id).where(UserSkillNode.user_id == user.id).limit(1)
    )
    if node is not None:
        return True
    artifact = session.scalar(
        select(ForgeArtifact.id).where(
            ForgeArtifact.user_id == user.id,
            ForgeArtifact.is_active.is_(True),
        ).limit(1)
    )
    return artifact is not None


def _next_node_for(session: Session, user: User) -> SpineNode | None:
    if not user.external_id:
        return None
    from career_forge.services.roadmap import get_user_roadmap

    roadmap = get_user_roadmap(session, user.external_id)
    ordered = sorted(roadmap.nodes, key=lambda node: node.sort_order)
    return next_node(
        [
            SpineNode(node.node_id, node.title, node.status)
            for node in ordered
        ]
    )
