"""Continuity email — quiet stretch, next Node, one accepted send (CAR-123)."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, datetime, time, timedelta

import pytest
from sqlalchemy import update
from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.user import User
from career_forge.db.session import SessionLocal, engine
from career_forge.services.continuity import (
    QUIET_STRETCH,
    SendWindow,
    SpineNode,
    Stretch,
    continuity_message,
    is_due,
    next_node,
    sweep_continuity_emails,
    try_send,
)

PRESENCE = datetime(2026, 10, 1, 12, 0, tzinfo=UTC)


def _stretch(**overrides: object) -> Stretch:
    base = Stretch(
        presence_at=PRESENCE,
        accepted_presence_at=None,
        email="ana@example.com",
        has_roadmap=True,
        reminders_allowed=True,
    )
    return replace(base, **overrides)  # type: ignore[arg-type]


def test_next_node_is_the_first_spine_node_that_is_neither_approved_nor_locked() -> None:
    nodes = [
        SpineNode("a", "Locked first", "bloqueado"),
        SpineNode("b", "Already passed", "aprovado"),
        SpineNode("c", "Retrieval", "em_estudo"),
        SpineNode("d", "Later", "recomendado"),
    ]

    found = next_node(nodes)

    assert found is not None
    assert found.node_id == "c"
    assert found.title == "Retrieval"


def test_next_node_is_absent_when_every_spine_node_is_approved_or_locked() -> None:
    nodes = [
        SpineNode("a", "Locked", "bloqueado"),
        SpineNode("b", "Passed", "aprovado"),
    ]

    assert next_node(nodes) is None


def test_quiet_stretch_is_168_hours_and_not_due_before_that() -> None:
    assert QUIET_STRETCH == timedelta(hours=168)
    assert is_due(_stretch(), PRESENCE + timedelta(hours=168) - timedelta(seconds=1)) is False
    assert is_due(_stretch(), PRESENCE + timedelta(hours=168)) is True


def test_one_accepted_send_covers_that_presence_until_a_new_one() -> None:
    accepted = _stretch(accepted_presence_at=PRESENCE)
    later = PRESENCE + timedelta(hours=200)

    assert is_due(accepted, later) is False

    fresh = _stretch(
        presence_at=later,
        accepted_presence_at=PRESENCE,
    )
    assert is_due(fresh, later + timedelta(hours=168)) is True


def test_missing_email_or_roadmap_is_not_due() -> None:
    due_at = PRESENCE + timedelta(hours=168)
    assert is_due(_stretch(email=None), due_at) is False
    assert is_due(_stretch(email="  "), due_at) is False
    assert is_due(_stretch(has_roadmap=False), due_at) is False
    assert is_due(_stretch(presence_at=None), due_at) is False


def test_locale_does_not_change_whether_the_stretch_is_due() -> None:
    due_at = PRESENCE + timedelta(hours=168)
    assert is_due(_stretch(locale="pt-BR"), due_at) is True
    assert is_due(_stretch(locale="pt-BR"), PRESENCE) is False


def test_reviewed_locale_sends_the_portuguese_letter() -> None:
    node = SpineNode("retrieval", "Retrieval", "em_estudo")
    subject, text, url = continuity_message(
        node,
        frontend_url="http://localhost:3300/career-forge",
        locale="pt-BR",
    )

    assert subject == "Continue com Retrieval"
    assert "Retrieval é o próximo nó da sua trilha." in text
    assert "/career-forge/privacy" in text
    assert url == "http://localhost:3300/career-forge/roadmap?from=continuity&node=retrieval"


def test_letter_names_the_next_node_and_does_not_say_the_learner_is_behind() -> None:
    node = SpineNode("retrieval", "Retrieval", "em_estudo")
    subject, text, url = continuity_message(
        node,
        frontend_url="http://localhost:3300/career-forge",
    )

    assert "Retrieval" in subject
    assert "Retrieval" in text
    assert url == "http://localhost:3300/career-forge/roadmap?from=continuity&node=retrieval"
    assert "behind" not in f"{subject}\n{text}".lower()


def test_letter_without_a_next_node_opens_the_roadmap() -> None:
    subject, text, url = continuity_message(
        None,
        frontend_url="http://localhost:3300/career-forge/",
    )

    assert url == "http://localhost:3300/career-forge/roadmap?from=continuity"
    assert "node=" not in url
    assert "behind" not in f"{subject}\n{text}".lower()
    assert text.endswith(url + "\n") or url in text


class _Mailer:
    def __init__(self, *, fail: bool = False) -> None:
        self.fail = fail
        self.sent: list[tuple[str, str, str]] = []

    def send_continuity(self, *, to_email: str, subject: str, text: str) -> None:
        if self.fail:
            raise RuntimeError("rejected")
        self.sent.append((to_email, subject, text))


def test_legacy_stretch_without_consent_never_sends() -> None:
    stretch = Stretch(
        presence_at=PRESENCE,
        accepted_presence_at=None,
        email="legacy@example.com",
        has_roadmap=True,
    )
    mailer = _Mailer()

    updated, accepted = try_send(
        stretch, None, mailer, frontend_url="https://example.com/career-forge"
    )

    assert mailer.sent == []
    assert accepted is False
    assert updated == stretch
    assert is_due(stretch, PRESENCE + QUIET_STRETCH) is False


@pytest.fixture
def sweep_session() -> Iterator[Session]:
    # The sweep scans all users and commits per send. Keep its entire audience local.
    with engine.connect() as connection:
        connection.begin()
        for table in ("users", "forge_artifacts", "user_skill_nodes"):
            connection.exec_driver_sql(
                f"CREATE TEMP TABLE {table} (LIKE {table} INCLUDING DEFAULTS "
                "INCLUDING IDENTITY) ON COMMIT DROP"
            )
        with SessionLocal(
            bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False
        ) as session:
            yield session


def _quiet_user(name: str) -> User:
    return User(
        display_name=name,
        email=f"{name}@example.com",
        roadmap_presence_at=PRESENCE,
        forge_artifacts=[ForgeArtifact(graph_run_id=name, title="Test", is_active=True)],
    )


def test_sweep_requires_consent_and_excludes_pending_deletion(sweep_session: Session) -> None:
    legacy = _quiet_user("legacy")
    deleted = _quiet_user("deleting")
    deleted.study_reminders_consent_at = PRESENCE
    deleted.deletion_requested_at = PRESENCE + timedelta(days=1)
    allowed = _quiet_user("allowed")
    allowed.study_reminders_consent_at = PRESENCE
    sweep_session.add_all([legacy, deleted, allowed])
    sweep_session.commit()
    mailer = _Mailer()

    sent = sweep_continuity_emails(
        sweep_session,
        now=PRESENCE + QUIET_STRETCH,
        mailer=mailer,
        frontend_url="https://example.com/career-forge",
    )

    assert sent == 1
    assert [email for email, _, _ in mailer.sent] == ["allowed@example.com"]


def test_sweep_respects_withdrawal_while_another_letter_is_sent(sweep_session: Session) -> None:
    users = [_quiet_user("one"), _quiet_user("two")]
    for user in users:
        user.study_reminders_consent_at = PRESENCE
    sweep_session.add_all(users)
    sweep_session.commit()

    class _WithdrawDuringSend(_Mailer):
        def send_continuity(self, *, to_email: str, subject: str, text: str) -> None:
            super().send_continuity(to_email=to_email, subject=subject, text=text)
            # Change the remaining recipient's preference independently of the ORM cache.
            sweep_session.connection().execute(
                update(User).where(User.email != to_email).values(study_reminders_consent_at=None)
            )

    mailer = _WithdrawDuringSend()
    sent = sweep_continuity_emails(
        sweep_session,
        now=PRESENCE + QUIET_STRETCH,
        mailer=mailer,
        frontend_url="https://example.com/career-forge",
    )

    assert sent == 1
    assert len(mailer.sent) == 1


def test_one_bad_record_does_not_stop_the_other_letters(sweep_session: Session) -> None:
    users = [_quiet_user("broken"), _quiet_user("fine")]
    for user in users:
        user.study_reminders_consent_at = PRESENCE
    users[0].reminder_days, users[0].reminder_timezone = [0], "Mars/Base"
    users[0].reminder_time = PRESENCE.time()
    sweep_session.add_all(users)
    sweep_session.commit()
    mailer = _Mailer()

    sent = sweep_continuity_emails(
        sweep_session, now=PRESENCE + QUIET_STRETCH, mailer=mailer,
        frontend_url="https://example.com/career-forge",
    )

    assert sent == 1
    assert [email for email, _, _ in mailer.sent] == ["fine@example.com"]


def test_rejected_send_does_not_spend_the_stretch() -> None:
    stretch = _stretch()
    mailer = _Mailer(fail=True)

    updated, accepted = try_send(
        stretch,
        SpineNode("c", "Retrieval", "em_estudo"),
        mailer,
        frontend_url="http://localhost:3300/career-forge",
    )

    assert accepted is False
    assert updated.accepted_presence_at is None
    assert mailer.sent == []


def test_accepted_send_uses_the_locale_carried_on_the_stretch() -> None:
    mailer = _Mailer()

    _updated, accepted = try_send(
        _stretch(locale="pt-BR"),
        SpineNode("retrieval", "Retrieval", "em_estudo"),
        mailer,
        frontend_url="http://localhost:3300/career-forge",
    )

    assert accepted is True
    _to, subject, text = mailer.sent[0]
    assert subject == "Continue com Retrieval"
    assert "próximo nó da sua trilha" in text
    assert "behind" not in text.lower()


def test_accepted_send_records_the_presence_it_covered() -> None:
    stretch = _stretch()
    mailer = _Mailer()

    updated, accepted = try_send(
        stretch,
        None,
        mailer,
        frontend_url="http://localhost:3300/career-forge",
    )

    assert accepted is True
    assert updated.accepted_presence_at == PRESENCE
    assert len(mailer.sent) == 1
    to_email, _subject, text = mailer.sent[0]
    assert to_email == "ana@example.com"
    assert "from=continuity" in text
    assert "behind" not in text.lower()


def test_https_labs_origin_is_the_continuity_link(monkeypatch: pytest.MonkeyPatch) -> None:
    from career_forge.config import settings

    monkeypatch.setattr(settings, "mailer_backend", "smtp")
    mailer = _Mailer()

    _updated, accepted = try_send(
        _stretch(),
        None,
        mailer,
        frontend_url="https://labs.borderlesscoding.com/career-forge",
    )

    assert accepted is True
    assert (
        "https://labs.borderlesscoding.com/career-forge/roadmap?from=continuity"
        in mailer.sent[0][2]
    )


def test_illegal_continuity_base_does_not_spend_the_stretch(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from career_forge.config import settings

    monkeypatch.setattr(settings, "mailer_backend", "smtp")
    mailer = _Mailer()

    updated, accepted = try_send(
        _stretch(),
        None,
        mailer,
        frontend_url="http://localhost:3300/career-forge",
    )

    assert accepted is False
    assert updated.accepted_presence_at is None
    assert mailer.sent == []


def test_try_send_refuses_a_stretch_that_is_not_due() -> None:
    stretch = _stretch(accepted_presence_at=PRESENCE)
    mailer = _Mailer()

    with pytest.raises(ValueError):
        try_send(
            stretch,
            None,
            mailer,
            frontend_url="http://localhost:3300/career-forge",
            now=PRESENCE + timedelta(hours=200),
        )

    assert mailer.sent == []


# 2026-10-08 is a Thursday, one week after PRESENCE.
@pytest.mark.parametrize(
    ("window", "now", "due"),
    [
        # 19:00 in São Paulo is 22:00 UTC.
        (SendWindow((3,), time(19), "America/Sao_Paulo"), datetime(2026, 10, 8, 21, 59, tzinfo=UTC), False),
        (SendWindow((3,), time(19), "America/Sao_Paulo"), datetime(2026, 10, 8, 22, 0, tzinfo=UTC), True),
        # It is already Friday in UTC and still Thursday for her.
        (SendWindow((3,), time(19), "America/Sao_Paulo"), datetime(2026, 10, 9, 2, 0, tzinfo=UTC), True),
        (SendWindow((3,), time(19), "America/Sao_Paulo"), datetime(2026, 10, 9, 3, 0, tzinfo=UTC), False),
        # Friday in Tokyo while it is Thursday in UTC.
        (SendWindow((4,), time(6), "Asia/Tokyo"), datetime(2026, 10, 8, 21, 0, tzinfo=UTC), True),
        (SendWindow((0, 2), time(8), "UTC"), datetime(2026, 10, 8, 12, 0, tzinfo=UTC), False),
        # An hourly sweep passes at 23:00 and at midnight.
        (SendWindow((3,), time(23, 30), "UTC"), datetime(2026, 10, 9, 0, 0, tzinfo=UTC), True),
        (SendWindow((3,), time(23, 30), "UTC"), datetime(2026, 10, 9, 0, 30, tzinfo=UTC), False),
    ],
)
def test_a_reminder_waits_for_the_day_and_time_she_chose(
    window: SendWindow, now: datetime, due: bool
) -> None:
    assert is_due(_stretch(window=window), now) is due
    assert is_due(_stretch(window=window, reminders_allowed=False), now) is False


def test_the_sweep_sends_once_inside_her_window(sweep_session: Session) -> None:
    user = _quiet_user("windowed")
    user.study_reminders_consent_at = PRESENCE
    user.reminder_days, user.reminder_time = [4], time(19)
    user.reminder_timezone = "America/Sao_Paulo"
    sweep_session.add(user)
    sweep_session.commit()
    mailer = _Mailer()
    start = PRESENCE + QUIET_STRETCH

    sent = [
        hour
        for hour in range(24 * 10)
        if sweep_continuity_emails(
            sweep_session, now=start + timedelta(hours=hour), mailer=mailer,
            frontend_url="https://example.com/career-forge",
        )
    ]

    assert [start + timedelta(hours=hour) for hour in sent] == [datetime(2026, 10, 9, 22, tzinfo=UTC)]
