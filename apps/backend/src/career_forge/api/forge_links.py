"""Public share / resume deep-link routes (CAR-27)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from career_forge.auth.email_session import (
    attach_email_session_cookie,
    attach_pending_adopt_cookie,
    learner_token_from_request,
    public_session_body,
)
from career_forge.auth.jwt_tokens import EMAIL_PROVIDER
from career_forge.auth.providers import get_auth_provider
from career_forge.db.session import get_db
from career_forge.schemas.forge_access_tokens import ResumeConsumeResponse
from career_forge.schemas.roadmap import RoadmapResponse
from career_forge.services import forge_access_tokens as forge_access_tokens_service
from career_forge.services.pending_email_adopt import create_pending_adopt

router = APIRouter()


def _current_email_external_id(request: Request) -> str | None:
    token, _source = learner_token_from_request(request)
    if not token:
        return None
    try:
        principal = get_auth_provider().verify(token)
    except ValueError:
        return None
    if principal.provider != EMAIL_PROVIDER:
        return None
    return principal.external_id


# Under /public/* so Next.js app routes /share and /resume can own the same
# path segments on same-origin Labs (rewrites lose to filesystem pages).
@router.get("/public/share/{token}", response_model=RoadmapResponse)
def get_shared_forge(
    token: str,
    response: Response,
    db: Session = Depends(get_db),
) -> RoadmapResponse:
    response.headers["Cache-Control"] = "private, no-store"
    return forge_access_tokens_service.resolve_share(db, token)


@router.post("/public/resume/{token}", response_model=ResumeConsumeResponse)
def consume_resume_link(
    token: str,
    request: Request,
    db: Session = Depends(get_db),
) -> JSONResponse:
    result = forge_access_tokens_service.consume_resume(db, token)
    current = _current_email_external_id(request)
    owner = result["external_id"]
    if forge_access_tokens_service.resume_conflicts_with_current_session(
        db,
        current_external_id=current,
        owner_external_id=owner,
    ):
        pending = create_pending_adopt(db, external_id=owner)
        response = JSONResponse(
            status_code=409,
            content={
                "detail": {
                    "code": "resume_conflict",
                    "message": "This browser already has a different Email identity session",
                    "existing": {
                        "external_id": owner,
                        "token_type": "bearer",
                    },
                }
            },
        )
        attach_pending_adopt_cookie(response, pending)
        return response

    body = public_session_body(result)
    body["conflict"] = False
    response = JSONResponse(content=body)
    attach_email_session_cookie(response, result["access_token"])
    return response
