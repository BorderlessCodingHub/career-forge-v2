"""Sentry init for the API. No-op when SENTRY_DSN is empty."""

from __future__ import annotations

import re
from typing import Any

import sentry_sdk

from career_forge.config import settings


# Whoever has one of these links can open it: public Roadmaps, resume, account, stream.
_LINK_SECRETS = (
    re.compile(r"(\b(?:share|resume)/)[\w-]{20,}"),
    re.compile(r"(\b(?:token|ticket|code|state)=)[^&#\s\"']+"),
)


def _without_link_secrets(value: Any) -> Any:
    if isinstance(value, str):
        for secret in _LINK_SECRETS:
            value = secret.sub(r"\1[hidden]", value)
        return value
    if isinstance(value, dict):
        return {key: _without_link_secrets(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_without_link_secrets(item) for item in value]
    return value


def _scrub(event: dict[str, Any], _hint: dict[str, Any]) -> dict[str, Any]:
    event.pop("user", None)
    return _without_link_secrets(event)


# sentry-sdk 3 removed send_default_pii; this matches the old False behavior.
_DATA_COLLECTION = {
    "user_info": False,
    # A frame may hold a résumé, a conversation or an answer.
    "stack_frame_variables": False,
    "http_bodies": [],
    "graphql": {"document": False, "variables": False},
    "gen_ai": {"inputs": False, "outputs": False},
    "mcp": {"inputs": False, "outputs": False},
    "database_query_data": False,
    "queues": False,
    "http_headers": {
        "request": {
            "mode": "denylist",
            "terms": ["forwarded", "-ip", "remote-", "via", "-user"],
        },
    },
    "cookies": {
        "mode": "denylist",
        "terms": ["forwarded", "-ip", "remote-", "via", "-user"],
    },
    "url_query_params": {
        "mode": "denylist",
        "terms": ["forwarded", "-ip", "remote-", "via", "-user"],
    },
}


def init_sentry() -> None:
    dsn = settings.sentry_dsn.strip()
    if not dsn:
        return
    environment = settings.sentry_environment.strip() or settings.env
    release = settings.sentry_release.strip() or None
    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        release=release,
        data_collection=_DATA_COLLECTION,
        traces_sample_rate=1.0 if settings.env.lower() != "production" else 0.1,
        before_send=_scrub,
        # The first is for traces sent whole, the second for traces sent span by span.
        before_send_transaction=_scrub,
        before_send_span=_scrub,
    )
