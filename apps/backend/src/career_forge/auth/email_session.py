"""Email identity session cookie (LABS01-249 / ADR-012)."""

from __future__ import annotations

from starlette.requests import Request
from starlette.responses import Response

from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings


def email_session_cookie_params(*, max_age: int | None = None) -> dict[str, object]:
    local = settings.env.lower() in {"local", "test"}
    ttl = max_age if max_age is not None else settings.jwt_anon_ttl_days * 24 * 3600
    return {
        "key": settings.email_session_cookie_name,
        "httponly": True,
        "secure": not local,
        "samesite": "lax",
        "path": settings.email_session_cookie_path_resolved,
        "max_age": ttl,
    }


def pending_adopt_cookie_params(*, max_age: int | None = None) -> dict[str, object]:
    local = settings.env.lower() in {"local", "test"}
    ttl = max_age if max_age is not None else settings.pending_adopt_ttl_seconds
    return {
        "key": settings.pending_adopt_cookie_name,
        "httponly": True,
        "secure": not local,
        "samesite": "lax",
        "path": settings.email_session_cookie_path_resolved,
        "max_age": ttl,
    }


def attach_email_session_cookie(response: Response, token: str) -> None:
    params = email_session_cookie_params()
    response.set_cookie(value=token, **params)


def clear_email_session_cookie(response: Response) -> None:
    params = email_session_cookie_params(max_age=0)
    response.delete_cookie(
        key=str(params["key"]),
        path=str(params["path"]),
        secure=bool(params["secure"]),
        httponly=True,
        samesite="lax",
    )


def attach_pending_adopt_cookie(response: Response, token: str) -> None:
    params = pending_adopt_cookie_params()
    response.set_cookie(value=token, **params)


def clear_pending_adopt_cookie(response: Response) -> None:
    params = pending_adopt_cookie_params(max_age=0)
    response.delete_cookie(
        key=str(params["key"]),
        path=str(params["path"]),
        secure=bool(params["secure"]),
        httponly=True,
        samesite="lax",
    )


def bearer_token_from_request(request: Request) -> str | None:
    header = request.headers.get("authorization") or request.headers.get("Authorization")
    if not header or not header.lower().startswith("bearer "):
        return None
    token = header[7:].strip()
    return token or None


def cookie_token_from_request(request: Request) -> str | None:
    raw = request.cookies.get(settings.email_session_cookie_name)
    if not raw:
        return None
    token = raw.strip()
    return token or None


def learner_token_from_request(request: Request) -> tuple[str | None, str | None]:
    """Return ``(token, source)``. Bearer wins when both arrive."""
    bearer = bearer_token_from_request(request)
    if bearer:
        return bearer, "bearer"
    cookie = cookie_token_from_request(request)
    if cookie:
        return cookie, "cookie"
    return None, None


def mint_email_session(external_id: str) -> str:
    return get_auth_provider().mint_email(external_id)


def public_session_body(payload: dict) -> dict:
    """Login JSON the browser may read — never the JWT."""
    body = dict(payload)
    body.pop("access_token", None)
    return body
