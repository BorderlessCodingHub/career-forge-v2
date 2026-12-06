"""OAuth for the Coding agent. The browser response never carries the credential."""

from __future__ import annotations

import uuid
from urllib.parse import parse_qs

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from career_forge.api.deps import EmailExternalId
from career_forge.db.session import get_db
from career_forge.services.coding_agent_oauth import (
    allow_authorization,
    exchange_authorization_code,
    refresh_access,
    refuse_authorization,
    open_authorization,
    register_client,
    registered_redirects,
)

router = APIRouter()


class OAuthClientRegistration(BaseModel):
    model_config = ConfigDict(extra="ignore")

    client_name: str = Field(min_length=1, max_length=80)
    redirect_uris: list[str] = Field(min_length=1)
    token_endpoint_auth_method: str
    grant_types: list[str] = Field(default_factory=list)
    response_types: list[str] = Field(default_factory=list)


class OAuthVisit(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    adding_another: bool


@router.post("/register", status_code=201)
def post_oauth_register(
    body: OAuthClientRegistration,
    db: Session = Depends(get_db),
) -> JSONResponse:
    row = register_client(
        db,
        client_name=body.client_name,
        redirect_uris=body.redirect_uris,
        token_endpoint_auth_method=body.token_endpoint_auth_method,
    )
    return JSONResponse(
        status_code=201,
        content={
            "client_id": row.client_id,
            "client_name": row.name,
            "redirect_uris": registered_redirects(row),
            "grant_types": body.grant_types,
            "response_types": body.response_types,
            "token_endpoint_auth_method": "none",
        },
    )


@router.get("/authorize", response_model=OAuthVisit)
def get_oauth_authorize(
    external_id: EmailExternalId,
    client_id: str,
    redirect_uri: str,
    code_challenge: str,
    code_challenge_method: str,
    state: str,
    response_type: str,
    db: Session = Depends(get_db),
) -> OAuthVisit:
    row, name, email, adding_another = open_authorization(
        db,
        external_id=external_id,
        client_id=client_id,
        redirect_uri=redirect_uri,
        code_challenge=code_challenge,
        code_challenge_method=code_challenge_method,
        state=state,
        response_type=response_type,
    )
    return OAuthVisit(
        id=row.id,
        name=name,
        email=email,
        adding_another=adding_another,
    )


class OAuthAllow(BaseModel):
    redirect_to: str


@router.post("/authorize/{authorization_id}/allow", response_model=OAuthAllow)
def post_oauth_allow(
    authorization_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> OAuthAllow:
    return OAuthAllow(
        redirect_to=allow_authorization(
            db,
            external_id=external_id,
            authorization_id=authorization_id,
        ),
    )


@router.post("/authorize/{authorization_id}/leave", status_code=200)
def post_oauth_leave(
    authorization_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    refuse_authorization(
        db,
        external_id=external_id,
        authorization_id=authorization_id,
    )
    return {}


@router.post("/authorize/{authorization_id}/refuse", status_code=200)
def post_oauth_refuse(
    authorization_id: uuid.UUID,
    external_id: EmailExternalId,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    refuse_authorization(
        db,
        external_id=external_id,
        authorization_id=authorization_id,
    )
    return {}


def _form_value(raw: bytes, key: str) -> str:
    values = parse_qs(raw.decode("utf-8"), keep_blank_values=False).get(key) or []
    return values[0] if values else ""


@router.post("/token")
async def post_oauth_token(
    request: Request,
    db: Session = Depends(get_db),
) -> JSONResponse:
    raw = await request.body()
    grant_type = _form_value(raw, "grant_type")
    if grant_type == "authorization_code":
        access, refresh, expires_in = exchange_authorization_code(
            db,
            client_id=_form_value(raw, "client_id"),
            code=_form_value(raw, "code"),
            redirect_uri=_form_value(raw, "redirect_uri"),
            code_verifier=_form_value(raw, "code_verifier"),
        )
    elif grant_type == "refresh_token":
        access, refresh, expires_in = refresh_access(db, _form_value(raw, "refresh_token"))
    else:
        return JSONResponse(status_code=400, content={"error": "unsupported_grant_type"})
    return JSONResponse(
        content={
            "access_token": access,
            "token_type": "Bearer",
            "expires_in": expires_in,
            "refresh_token": refresh,
        },
        headers={"Cache-Control": "no-store"},
    )
