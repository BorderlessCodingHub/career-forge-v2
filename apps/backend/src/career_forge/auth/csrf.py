"""Origin checks for cookie Email identity (LABS01-249 / ADR-012)."""

from __future__ import annotations

from urllib.parse import urlparse

from starlette.requests import Request

from career_forge.config import settings


def _normalize_origin(value: str) -> str:
    return value.strip().rstrip("/")


def request_origin(request: Request) -> str | None:
    origin = request.headers.get("origin") or request.headers.get("Origin")
    if origin is not None and origin.strip():
        return _normalize_origin(origin)
    referer = request.headers.get("referer") or request.headers.get("Referer")
    if not referer or not referer.strip():
        return None
    parsed = urlparse(referer.strip())
    if not parsed.scheme or not parsed.netloc:
        return None
    return _normalize_origin(f"{parsed.scheme}://{parsed.netloc}")


def origin_is_allowlisted(origin: str) -> bool:
    allowed = {_normalize_origin(item) for item in settings.cors_origin_list}
    return origin in allowed


def cookie_mutation_origin_allowed(request: Request) -> bool:
    """Cookie-authenticated mutation: Origin or Referer must be allowlisted."""
    origin = request_origin(request)
    if origin is None:
        return False
    return origin_is_allowlisted(origin)


def public_session_open_origin_allowed(request: Request) -> bool:
    """Public POST that opens a session: missing Origin/Referer stays allowed."""
    origin = request_origin(request)
    if origin is None:
        return True
    return origin_is_allowlisted(origin)
