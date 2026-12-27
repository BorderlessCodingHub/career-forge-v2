"""Auth HTTP routes — anonymous mint + email OTP (CAR-23 / CAR-44)."""

from __future__ import annotations

import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from career_forge.identity_method import (
    email_otp_required_for_legacy_clients,
    raise_if_learner_otp_gone,
)
from career_forge.auth.email_session import (
    attach_email_session_cookie,
    attach_pending_adopt_cookie,
    clear_email_session_cookie,
    clear_pending_adopt_cookie,
    learner_token_from_request,
    mint_email_session,
    public_session_body,
)
from career_forge.auth.jwt_tokens import ANON_PROVIDER, EMAIL_PROVIDER
from career_forge.auth.providers import get_auth_provider
from career_forge.auth.token_revocation import revoke_token
from career_forge.api.deps import get_session_principal, require_email_provider
from career_forge.auth.principal import AuthPrincipal
from career_forge.config import settings
from career_forge.db.repositories.user import user_for_sign_in
from career_forge.db.session import get_db
from career_forge.schemas.otp import (
    AccountAckResponse,
    AccountEmailBody,
    AccountForgotResponse,
    AccountResetBody,
    AccountSignupBody,
    AccountTokenBody,
    IdentityModeResponse,
    OtpRequestBody,
    OtpRequestResponse,
    OtpVerifyBody,
    OtpVerifyResponse,
    PilotEnterBody,
    SessionProbeResponse,
    SigninBody,
    SigninResponse,
)
from career_forge.errors import (
    BorderlessOAuthFailedError,
    EmailOwnedConflictError,
    GoneError,
)
from career_forge.services.pending_email_adopt import (
    consume_pending_adopt,
    create_pending_adopt,
    discard_pending_adopt,
)
from career_forge.services.borderless_oauth import (
    _COOKIE_NONCE,
    _COOKIE_STATE,
    _COOKIE_VERIFIER,
    authorization_request,
    complete_authorization,
    cookie_params,
    oauth_configured,
)
from career_forge.services.career_forge_password import (
    confirm_account,
    register_account,
    request_password_reset,
    resend_confirmation,
    reset_password,
    sign_in,
)
from career_forge.services.otp import request_otp, verify_otp
from career_forge.services.pilot_enter import enter_pilot

router = APIRouter()

_EXTERNAL_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$")


class AnonMintRequest(BaseModel):
    """Optional ``external_id`` migrates an existing localStorage anon id into a JWT."""

    external_id: str | None = Field(default=None, max_length=64)


class AnonMintResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    external_id: str
    provider: str = ANON_PROVIDER
    expires_in: int


def _normalize_external_id(raw: str | None) -> str:
    if raw is None or not raw.strip():
        return f"user-{uuid.uuid4().hex[:8]}"
    candidate = raw.strip()
    if not _EXTERNAL_ID_RE.match(candidate):
        return f"user-{uuid.uuid4().hex[:8]}"
    return candidate


def _email_session_json(payload: dict, *, status_code: int = 200) -> JSONResponse:
    token = str(payload["access_token"])
    body = public_session_body(payload)
    response = JSONResponse(status_code=status_code, content=body)
    attach_email_session_cookie(response, token)
    return response


def _pending_conflict_response(
    db: Session,
    *,
    existing: dict[str, object],
) -> JSONResponse:
    owner_id = str(existing["external_id"])
    pending = create_pending_adopt(db, external_id=owner_id)
    response = JSONResponse(
        status_code=409,
        content={
            "detail": {
                "code": "email_owned",
                "message": "email already linked to another account",
                "existing": public_session_body(existing),
            }
        },
    )
    attach_pending_adopt_cookie(response, pending)
    return response


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip() or "unknown"
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.post("/anon/mint", response_model=AnonMintResponse)
def mint_anonymous_token(
    body: AnonMintRequest,
    db: Session = Depends(get_db),
) -> AnonMintResponse:
    """Mint an anonymous Bearer JWT and ensure ``users.external_id`` exists."""
    external_id = _normalize_external_id(body.external_id)
    external_id = user_for_sign_in(db, external_id).external_id
    db.commit()
    token = get_auth_provider().mint_anonymous(external_id)
    return AnonMintResponse(
        access_token=token,
        external_id=external_id,
        expires_in=settings.jwt_anon_ttl_days * 24 * 3600,
    )


@router.get("/identity-mode", response_model=IdentityModeResponse)
def identity_mode() -> IdentityModeResponse:
    """Public: learner entry method (CAR-100 / CAR-102)."""
    method = settings.resolved_identity_method()
    return IdentityModeResponse(
        email_otp_required=email_otp_required_for_legacy_clients(method),
        method=method,
        signup_url=settings.borderless_signup_url.strip(),
        forgot_password_url=settings.borderless_forgot_password_url.strip(),
        borderless_oauth=oauth_configured(),
    )


@router.post("/account/signup", response_model=AccountAckResponse)
def account_signup(
    body: AccountSignupBody,
    request: Request,
    db: Session = Depends(get_db),
) -> AccountAckResponse:
    """Create a pending Career Forge account and email a confirmation link."""
    register_account(
        db,
        name=body.name,
        email=body.email,
        password=body.password,
        phone=body.phone,
        client_ip=_client_ip(request),
    )
    return AccountAckResponse(email=body.email)


@router.post("/account/resend", response_model=AccountAckResponse)
def account_resend(
    body: AccountEmailBody,
    request: Request,
    db: Session = Depends(get_db),
) -> AccountAckResponse:
    """Send another confirmation link. Does not change the pending password."""
    resend_confirmation(db, email=body.email, client_ip=_client_ip(request))
    return AccountAckResponse(email=body.email)


@router.post("/account/confirm", response_model=SigninResponse)
def account_confirm(
    body: AccountTokenBody,
    db: Session = Depends(get_db),
) -> Response:
    """Consume the confirmation link and open the session."""
    return _email_session_json(confirm_account(db, token=body.token))


@router.post("/account/forgot", response_model=AccountForgotResponse)
def account_forgot(
    body: AccountEmailBody,
    request: Request,
    db: Session = Depends(get_db),
) -> AccountForgotResponse:
    """Ask for a password-reset link. The response does not reveal the account."""
    request_password_reset(db, email=body.email, client_ip=_client_ip(request))
    return AccountForgotResponse()


@router.post("/account/reset", response_model=SigninResponse)
def account_reset(
    body: AccountResetBody,
    db: Session = Depends(get_db),
) -> Response:
    """Store a new Career Forge password from a reset link and open a session."""
    return _email_session_json(reset_password(db, token=body.token, password=body.password))


@router.post("/account/signin", response_model=SigninResponse)
def account_signin(
    body: SigninBody,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Open a session with the stored Career Forge password."""
    result = sign_in(
        db,
        email=body.email,
        password=body.password,
        client_ip=_client_ip(request),
    )
    return _email_session_json(result)


class OAuthCallbackBody(BaseModel):
    code: str = Field(min_length=1, max_length=2048)
    state: str = Field(min_length=1, max_length=512)


def _set_oauth_cookies(response: Response, values: dict[str, str]) -> None:
    params = cookie_params()
    for key, value in values.items():
        response.set_cookie(key=key, value=value, **params)


def _clear_oauth_cookies(response: Response) -> None:
    params = cookie_params()
    for key in (_COOKIE_STATE, _COOKIE_NONCE, _COOKIE_VERIFIER):
        response.delete_cookie(key=key, path=str(params["path"]))


@router.get("/borderless/start")
def borderless_oauth_start() -> Response:
    """Redirect to Borderless. Absent credentials do not start a redirect."""
    if not oauth_configured():
        raise BorderlessOAuthFailedError()
    url, cookies = authorization_request()
    response = Response(status_code=302, headers={"location": url})
    _set_oauth_cookies(response, cookies)
    return response


@router.post("/borderless/callback", response_model=SigninResponse)
@router.post("/borderless/exchange", response_model=SigninResponse)
def borderless_oauth_callback(
    body: OAuthCallbackBody,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Exchange the authorization code and Set-Cookie the Email identity session."""
    result = complete_authorization(
        db,
        code=body.code,
        state=body.state,
        cookie_state=request.cookies.get(_COOKIE_STATE),
        cookie_nonce=request.cookies.get(_COOKIE_NONCE),
        cookie_verifier=request.cookies.get(_COOKIE_VERIFIER),
    )
    response = _email_session_json(result)
    _clear_oauth_cookies(response)
    return response


@router.post("/signin", response_model=SigninResponse)
def borderless_password_signin() -> SigninResponse:
    """Borderless email and password sign-in is retired."""
    raise GoneError("Borderless password sign-in is gone — use Borderless sign-in")


def _resolve_enter_external_id(request: Request, body: PilotEnterBody) -> str:
    """Bearer, cookie, body ``external_id``, or a fresh id — enter does not require prior mint."""
    token, _source = learner_token_from_request(request)
    if token:
        try:
            return get_auth_provider().verify(token).external_id
        except ValueError:
            pass
    if body.external_id:
        return _normalize_external_id(body.external_id)
    return _normalize_external_id(None)


@router.post("/pilot/enter", response_model=OtpVerifyResponse)
def pilot_enter(
    body: PilotEnterBody,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Mint email JWT when the address is on the pilot list (CAR-100 freeze)."""
    result = enter_pilot(
        db,
        email=body.email,
        client_ip=_client_ip(request),
        external_id=_resolve_enter_external_id(request, body),
    )
    return _email_session_json(result)


@router.get("/session", response_model=SessionProbeResponse)
def auth_session(
    principal: AuthPrincipal = Depends(require_email_provider),
) -> SessionProbeResponse:
    """Product-loop session probe — identity JSON, never the JWT."""
    return SessionProbeResponse(external_id=principal.external_id)


@router.post("/otp/request", response_model=OtpRequestResponse)
def otp_request(
    body: OtpRequestBody,
    request: Request,
    db: Session = Depends(get_db),
) -> OtpRequestResponse:
    """Send a 6-digit OTP to ``email`` (dev: log mailer). Public + rate-limited."""
    expires_in = request_otp(
        db,
        email=body.email,
        client_ip=_client_ip(request),
    )
    return OtpRequestResponse(email=body.email, expires_in=expires_in)


def _resolve_verify_external_id(request: Request, body: OtpVerifyBody) -> str:
    """Bearer, cookie, or body ``external_id`` (happy path without anon mint)."""
    token, _source = learner_token_from_request(request)
    if token:
        try:
            principal = get_auth_provider().verify(token)
            return principal.external_id
        except ValueError:
            pass
    if body.external_id:
        return _normalize_external_id(body.external_id)
    raise HTTPException(
        status_code=401,
        detail="Missing Bearer token or external_id for OTP verify",
    )


@router.post("/otp/verify", response_model=OtpVerifyResponse)
def otp_verify(
    body: OtpVerifyBody,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Verify OTP → promote anon or 409 conflict payload for chooser."""
    raise_if_learner_otp_gone(settings.resolved_identity_method())
    external_id = _resolve_verify_external_id(request, body)
    try:
        result = verify_otp(
            db,
            external_id=external_id,
            email=body.email,
            code=body.code,
        )
    except EmailOwnedConflictError as exc:
        return _pending_conflict_response(db, existing=exc.existing)
    return _email_session_json(result)


@router.post("/pending-adopt/discard", status_code=204)
def pending_adopt_discard(
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Keep local — drop the pending adopt bound to this browser."""
    discard_pending_adopt(db, request.cookies.get(settings.pending_adopt_cookie_name))
    response = Response(status_code=204)
    clear_pending_adopt_cookie(response)
    return response


@router.post("/pending-adopt/switch")
def pending_adopt_switch(
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Switch — consume the pending adopt and Set-Cookie the owner session."""
    external_id = consume_pending_adopt(
        db,
        request.cookies.get(settings.pending_adopt_cookie_name),
    )
    if not external_id:
        raise HTTPException(status_code=401, detail="Pending adopt is missing or expired")
    token = mint_email_session(external_id)
    response = JSONResponse(
        content={
            "external_id": external_id,
            "provider": EMAIL_PROVIDER,
            "token_type": "bearer",
            "expires_in": settings.jwt_anon_ttl_days * 24 * 3600,
        }
    )
    attach_email_session_cookie(response, token)
    clear_pending_adopt_cookie(response)
    return response


@router.post("/sign-out", status_code=204)
def sign_out(
    request: Request,
    db: Session = Depends(get_db),
    _principal: AuthPrincipal = Depends(get_session_principal),
) -> Response:
    """Revoke the current access token jti (this device only)."""
    token, _source = learner_token_from_request(request)
    if not token:
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization Bearer token")
    try:
        revoke_token(db, token)
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=401, detail="Invalid or expired Bearer token") from exc
    response = Response(status_code=204)
    clear_email_session_cookie(response)
    return response
