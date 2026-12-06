"""OAuth discovery for Coding agents. The documents name this site, not a pasted secret."""

from __future__ import annotations

from fastapi import APIRouter, Request

from career_forge.config import settings

router = APIRouter()


def public_base(request: Request) -> str:
    """The site she opens and the Coding agent calls.

    A proxy that sets both forwarded headers can name that site. Otherwise the
    configured frontend URL is the one, so an internal Host does not become the
    authorization page.
    """

    forwarded_host = request.headers.get("x-forwarded-host")
    forwarded_proto = request.headers.get("x-forwarded-proto")
    if forwarded_host and forwarded_proto:
        prefix = (request.headers.get("x-forwarded-prefix") or "").rstrip("/")
        return f"{forwarded_proto}://{forwarded_host}{prefix}".rstrip("/")
    return settings.frontend_url.rstrip("/")


@router.get("/.well-known/oauth-authorization-server")
def oauth_authorization_server(request: Request) -> dict[str, object]:
    base = public_base(request)
    return {
        "issuer": base,
        "authorization_endpoint": f"{base}/coding-agent/connect",
        "token_endpoint": f"{base}/oauth/token",
        "registration_endpoint": f"{base}/oauth/register",
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
        "token_endpoint_auth_methods_supported": ["none"],
    }


@router.get("/.well-known/oauth-protected-resource")
def oauth_protected_resource(request: Request) -> dict[str, object]:
    base = public_base(request)
    return {
        "resource": f"{base}/mcp",
        "authorization_servers": [base],
        "bearer_methods_supported": ["header"],
    }
