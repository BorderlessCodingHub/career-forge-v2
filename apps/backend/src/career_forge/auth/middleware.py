"""Learner auth middleware — cookie or Bearer; Operator stays cookie-only."""

from __future__ import annotations

import re

from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from career_forge.auth.csrf import (
    cookie_mutation_origin_allowed,
    public_session_open_origin_allowed,
)
from career_forge.auth.email_session import learner_token_from_request
from career_forge.auth.operator_session import attach_operator_principal
from career_forge.auth.providers import get_auth_provider
from career_forge.db.session import SessionLocal
from career_forge.errors import DomainError, ForbiddenError

# Forge SSE stays Bearer-exempt; ticket is validated in the stream handler (CAR-26).
# Share/resume deep-links are public; token validity is enforced in handlers (CAR-27).
_PUBLIC_EXACT = frozenset(
    {
        "/health",
        "/openapi.json",
        "/docs",
        "/docs/oauth2-redirect",
        "/redoc",
        "/auth/anon/mint",
        "/auth/otp/request",
        "/auth/otp/verify",
        "/auth/identity-mode",
        "/auth/pilot/enter",
        "/auth/signin",
        "/auth/borderless/start",
        "/auth/borderless/callback",
        "/auth/borderless/exchange",
        "/auth/account/signup",
        "/auth/account/resend",
        "/auth/account/confirm",
        "/auth/account/forgot",
        "/auth/account/reset",
        "/auth/account/signin",
        "/auth/pending-adopt/discard",
        "/auth/pending-adopt/switch",
        "/billing/stripe/webhook",
        "/oauth/register",
        "/oauth/token",
        "/mcp",
        "/.well-known/oauth-authorization-server",
        "/.well-known/oauth-protected-resource",
        "/operator/auth/otp/request",
        "/operator/auth/otp/verify",
    }
)
_PUBLIC_PREFIXES = ("/docs", "/redoc")
_FORGE_STREAM_RE = re.compile(r"^/forge/[^/]+/stream$")
_PUBLIC_SHARE_RE = re.compile(r"^/public/share/[^/]+$")
_PUBLIC_RESUME_RE = re.compile(r"^/public/resume/[^/]+$")
_OPERATOR_PREFIX = "/operator"
_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
_SESSION_OPEN_EXACT = frozenset(
    {
        "/auth/otp/verify",
        "/auth/pilot/enter",
        "/auth/signin",
        "/auth/borderless/callback",
        "/auth/borderless/exchange",
        "/auth/account/confirm",
        "/auth/account/reset",
        "/auth/account/signin",
        "/auth/pending-adopt/switch",
        "/auth/pending-adopt/discard",
    }
)


def is_public_path(path: str) -> bool:
    if path in _PUBLIC_EXACT:
        return True
    if any(path.startswith(prefix) for prefix in _PUBLIC_PREFIXES):
        return True
    if _FORGE_STREAM_RE.match(path):
        return True
    if _PUBLIC_SHARE_RE.match(path):
        return True
    if _PUBLIC_RESUME_RE.match(path):
        return True
    return False


def _is_operator_path(path: str) -> bool:
    return path == _OPERATOR_PREFIX or path.startswith(f"{_OPERATOR_PREFIX}/")


def _opens_email_session(path: str, method: str) -> bool:
    if method != "POST":
        return False
    if path in _SESSION_OPEN_EXACT:
        return True
    return bool(_PUBLIC_RESUME_RE.match(path))


def _csrf_forbidden() -> JSONResponse:
    return JSONResponse(
        status_code=403,
        content={"detail": "Origin is not allowed"},
    )


def _attach_operator(request: Request) -> JSONResponse | None:
    """Set the Operator on the request, or say why she may not go on."""
    with SessionLocal() as db:
        try:
            attach_operator_principal(request, db)
            db.commit()
        except ForbiddenError as exc:
            db.rollback()
            return JSONResponse(
                status_code=exc.status_code,
                content={"detail": {"code": exc.code, "message": str(exc)}},
            )
        except ValueError as exc:
            db.rollback()
            return JSONResponse(
                status_code=401,
                content={"detail": "Operator session required"},
            )
        except DomainError as exc:
            db.rollback()
            return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})
    return None


class BearerAuthMiddleware(BaseHTTPMiddleware):
    """Require Email identity cookie or Bearer JWT; attach ``request.state.principal``."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        if _is_operator_path(path):
            return await self._dispatch_operator(request, call_next, path)

        if is_public_path(path):
            if _opens_email_session(path, request.method) and not public_session_open_origin_allowed(
                request
            ):
                return _csrf_forbidden()
            return await call_next(request)

        token, source = learner_token_from_request(request)
        if not token:
            return JSONResponse(
                status_code=401,
                content={"detail": "Missing or invalid Authorization Bearer token"},
            )
        try:
            # Reads the database. On the event loop, a full pool would stop every request.
            principal = await run_in_threadpool(get_auth_provider().verify, token)
        except ValueError:
            return JSONResponse(
                status_code=401,
                content={"detail": "Invalid or expired Bearer token"},
            )
        if (
            source == "cookie"
            and request.method not in _SAFE_METHODS
            and not cookie_mutation_origin_allowed(request)
        ):
            return _csrf_forbidden()
        request.state.principal = principal
        request.state.auth_source = source
        return await call_next(request)

    async def _dispatch_operator(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
        path: str,
    ) -> Response:
        if is_public_path(path):
            return await call_next(request)

        refused = await run_in_threadpool(_attach_operator, request)
        if refused is not None:
            return refused

        return await call_next(request)
