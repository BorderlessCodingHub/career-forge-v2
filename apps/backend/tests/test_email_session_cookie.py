"""Email identity session cookie (LABS01-249 / ADR-012)."""

from __future__ import annotations

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from career_forge.auth.jwt_tokens import EMAIL_PROVIDER
from career_forge.auth.providers import get_auth_provider
from career_forge.config import settings
from career_forge.db.models.user import User
from career_forge.db.repositories.user import ensure_user
from career_forge.db.session import SessionLocal
from career_forge.services import otp as otp_service

COOKIE = "cf_email_session"
PENDING = "cf_pending_adopt"


def _set_cookie_headers(response) -> list[str]:
    return response.headers.get_list("set-cookie")


def _cookie_header(response, name: str) -> str:
    for header in _set_cookie_headers(response):
        if header.lower().startswith(f"{name.lower()}="):
            return header
    raise AssertionError(f"missing Set-Cookie {name}: {_set_cookie_headers(response)}")


def _assert_email_cookie_flags(header: str) -> None:
    lowered = header.lower()
    assert "httponly" in lowered
    assert "samesite=lax" in lowered
    assert "path=/" in lowered
    assert "secure" not in lowered
    assert "domain=" not in lowered


def _mint_email_user(external_id: str, email: str | None = None) -> str:
    with SessionLocal() as session:
        user = ensure_user(session, external_id)
        if email:
            user.email = email
        user.membership_label = "base"
        user.membership_entitled = True
        session.commit()
    return get_auth_provider().mint_email(external_id)


def _otp_promote(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    *,
    external_id: str,
    email: str,
    code: str = "424242",
):
    monkeypatch.setattr(otp_service, "_generate_otp_code", lambda: code)
    requested = raw_client.post("/auth/otp/request", json={"email": email})
    assert requested.status_code == 200, requested.text
    return raw_client.post(
        "/auth/otp/verify",
        json={"email": email, "code": code, "external_id": external_id},
    )


def test_otp_verify_sets_httponly_cookie_and_omits_jwt(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-cookie-otp",
        email="cookie-otp@example.com",
    )
    assert verify.status_code == 200, verify.text
    body = verify.json()
    assert "access_token" not in body
    assert body["external_id"] == "user-cookie-otp"
    assert body["provider"] == EMAIL_PROVIDER
    header = _cookie_header(verify, COOKIE)
    _assert_email_cookie_flags(header)
    token = verify.cookies.get(COOKIE)
    assert token
    payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    assert payload["provider"] == EMAIL_PROVIDER
    assert payload["sub"] == "user-cookie-otp"
    assert payload.get("jti")
    assert payload["exp"] - payload["iat"] == settings.jwt_anon_ttl_days * 24 * 3600


def test_cookie_authenticates_protected_route(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-cookie-auth",
        email="cookie-auth@example.com",
    )
    assert verify.status_code == 200, verify.text
    profile = raw_client.get("/me/profile")
    assert profile.status_code == 200, profile.text


def test_bearer_still_authenticates_without_cookie(raw_client: TestClient) -> None:
    token = _mint_email_user("user-bearer-only")
    profile = raw_client.get(
        "/me/profile",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert profile.status_code == 200, profile.text


def test_bearer_wins_when_cookie_and_bearer_both_arrive(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-cookie-wins-loser",
        email="cookie-loser@example.com",
    )
    assert verify.status_code == 200, verify.text
    bearer = _mint_email_user("user-bearer-wins")
    session = raw_client.get(
        "/auth/session",
        headers={"Authorization": f"Bearer {bearer}"},
    )
    assert session.status_code == 200, session.text
    assert session.json()["external_id"] == "user-bearer-wins"
    assert "access_token" not in session.json()
    dumped = str(session.json())
    assert bearer not in dumped


def test_session_probe_returns_identity_json_never_jwt(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-session-probe",
        email="session-probe@example.com",
    )
    token = verify.cookies.get(COOKIE)
    session = raw_client.get("/auth/session")
    assert session.status_code == 200, session.text
    body = session.json()
    assert body["external_id"] == "user-session-probe"
    assert "access_token" not in body
    assert token not in str(body)


def test_session_probe_401_without_identity(raw_client: TestClient) -> None:
    session = raw_client.get("/auth/session")
    assert session.status_code == 401


def test_cookie_mutation_without_origin_is_forbidden(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-csrf-missing",
        email="csrf-missing@example.com",
    )
    assert verify.status_code == 200, verify.text
    denied = raw_client.post("/auth/sign-out")
    assert denied.status_code == 403


def test_cookie_mutation_with_allowlisted_origin_succeeds(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-csrf-ok",
        email="csrf-ok@example.com",
    )
    assert verify.status_code == 200, verify.text
    origin = settings.cors_origin_list[0]
    signed_out = raw_client.post("/auth/sign-out", headers={"Origin": origin})
    assert signed_out.status_code == 204, signed_out.text
    header = _cookie_header(signed_out, COOKIE)
    assert "max-age=0" in header.lower() or f"{COOKIE}=" in header
    reuse = raw_client.get("/me/profile")
    assert reuse.status_code == 401


def test_cookie_mutation_accepts_referer_when_origin_absent(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-csrf-referer",
        email="csrf-referer@example.com",
    )
    assert verify.status_code == 200, verify.text
    origin = settings.cors_origin_list[0]
    signed_out = raw_client.post(
        "/auth/sign-out",
        headers={"Referer": f"{origin}/career-forge/roadmap"},
    )
    assert signed_out.status_code == 204, signed_out.text


def test_valid_bearer_skips_origin_check(raw_client: TestClient) -> None:
    token = _mint_email_user("user-csrf-bearer")
    signed_out = raw_client.post(
        "/auth/sign-out",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert signed_out.status_code == 204, signed_out.text


def test_public_login_rejects_foreign_origin(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(otp_service, "_generate_otp_code", lambda: "111222")
    raw_client.post("/auth/otp/request", json={"email": "csrf-login@example.com"})
    denied = raw_client.post(
        "/auth/otp/verify",
        json={
            "email": "csrf-login@example.com",
            "code": "111222",
            "external_id": "user-csrf-login",
        },
        headers={"Origin": "https://evil.example"},
    )
    assert denied.status_code == 403
    assert COOKIE not in denied.cookies


def test_public_login_without_origin_still_allowed_for_curl(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-curl-login",
        email="curl-login@example.com",
    )
    assert verify.status_code == 200, verify.text
    assert verify.cookies.get(COOKIE)


def test_otp_conflict_holds_pending_adopt_without_jwt(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-conflict-owner",
        email="owned-cookie@example.com",
        code="101010",
    )
    assert owner.status_code == 200, owner.text
    raw_client.cookies.clear()

    monkeypatch.setattr(otp_service, "_generate_otp_code", lambda: "202020")
    raw_client.post("/auth/otp/request", json={"email": "owned-cookie@example.com"})
    conflict = raw_client.post(
        "/auth/otp/verify",
        json={
            "email": "owned-cookie@example.com",
            "code": "202020",
            "external_id": "user-conflict-anon",
        },
    )
    assert conflict.status_code == 409, conflict.text
    detail = conflict.json()["detail"]
    assert detail["code"] == "email_owned"
    existing = detail["existing"]
    assert existing["external_id"] == "user-conflict-owner"
    assert "access_token" not in existing
    assert COOKIE not in conflict.cookies
    assert conflict.cookies.get(PENDING)
    dumped = conflict.text
    assert "eyJ" not in dumped


def test_keep_local_discards_pending_adopt(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-keep-owner",
        email="keep-owned@example.com",
        code="303030",
    )
    assert owner.status_code == 200, owner.text
    raw_client.cookies.clear()

    monkeypatch.setattr(otp_service, "_generate_otp_code", lambda: "404040")
    raw_client.post("/auth/otp/request", json={"email": "keep-owned@example.com"})
    conflict = raw_client.post(
        "/auth/otp/verify",
        json={
            "email": "keep-owned@example.com",
            "code": "404040",
            "external_id": "user-keep-anon",
        },
    )
    assert conflict.status_code == 409, conflict.text
    discarded = raw_client.post("/auth/pending-adopt/discard")
    assert discarded.status_code == 204, discarded.text
    switched = raw_client.post("/auth/pending-adopt/switch")
    assert switched.status_code == 401
    assert COOKIE not in switched.cookies


def test_switch_consumes_pending_adopt_and_sets_cookie(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-switch-owner",
        email="switch-owned@example.com",
        code="505050",
    )
    assert owner.status_code == 200, owner.text
    raw_client.cookies.clear()

    monkeypatch.setattr(otp_service, "_generate_otp_code", lambda: "606060")
    raw_client.post("/auth/otp/request", json={"email": "switch-owned@example.com"})
    conflict = raw_client.post(
        "/auth/otp/verify",
        json={
            "email": "switch-owned@example.com",
            "code": "606060",
            "external_id": "user-switch-anon",
        },
    )
    assert conflict.status_code == 409, conflict.text
    switched = raw_client.post("/auth/pending-adopt/switch")
    assert switched.status_code == 200, switched.text
    assert "access_token" not in switched.json()
    assert switched.json()["external_id"] == "user-switch-owner"
    assert switched.cookies.get(COOKIE)
    session = raw_client.get("/auth/session")
    assert session.status_code == 200
    assert session.json()["external_id"] == "user-switch-owner"


def test_resume_conflict_holds_pending_adopt_without_jwt(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from career_forge.schemas.common import Priority, SkillStatus, UserSkillNode
    from career_forge.services.forge_persistence import persist_graph_ready

    def _persist(user: str, run_id: str):
        return persist_graph_ready(
            user,
            {
                "type": "graph_ready",
                "graph": [
                    UserSkillNode(
                        node_id=f"{run_id}-a",
                        title="A",
                        status=SkillStatus.RECOMENDADO,
                        mastery_score=20,
                        priority=Priority.HIGH,
                        rationale="r",
                        prerequisites=[],
                        key_concepts=[],
                        tasks=[{"title": "t", "outcome": "o", "evidence_prompt": "e"}],
                        references=[],
                    ).model_dump(mode="json")
                ],
            },
            graph_run_id=run_id,
            goal_id="rag-engineer",
        )

    owner_token = _mint_email_user("user-resume-owner", "resume-owner@example.com")
    owner_artifact = _persist("user-resume-owner", "run-resume-conflict-owner")
    assert owner_artifact is not None
    mint = raw_client.post(
        f"/me/forges/{owner_artifact.public_id}/resume",
        headers={"Authorization": f"Bearer {owner_token}"},
    )
    assert mint.status_code == 200, mint.text
    resume_token = mint.json()["token"]

    current = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-resume-local",
        email="resume-local@example.com",
        code="707070",
    )
    assert current.status_code == 200, current.text
    local_artifact = _persist("user-resume-local", "run-resume-conflict-local")
    assert local_artifact is not None

    conflict = raw_client.post(f"/public/resume/{resume_token}")
    assert conflict.status_code == 409, conflict.text
    detail = conflict.json()["detail"]
    assert detail["code"] == "resume_conflict"
    assert "access_token" not in str(detail)
    assert "eyJ" not in conflict.text
    assert conflict.cookies.get(PENDING)
    session = raw_client.get("/auth/session")
    assert session.status_code == 200
    assert session.json()["external_id"] == "user-resume-local"


def test_null_origin_does_not_fall_back_to_referer(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-csrf-null-origin",
        email="csrf-null-origin@example.com",
    )
    assert verify.status_code == 200, verify.text
    origin = settings.cors_origin_list[0]
    denied = raw_client.post(
        "/auth/sign-out",
        headers={
            "Origin": "null",
            "Referer": f"{origin}/career-forge/roadmap",
        },
    )
    assert denied.status_code == 403


def test_operator_still_refuses_email_identity_cookie(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-operator-refuse",
        email="operator-refuse@example.com",
    )
    assert verify.status_code == 200, verify.text
    denied = raw_client.get("/operator/me")
    assert denied.status_code in {401, 403}


def test_operator_cookie_wins_when_email_identity_cookie_is_also_present(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from career_forge.services import operator_otp as operator_otp_service

    monkeypatch.setattr(
        settings,
        "operator_allowlist",
        "ops@borderless.com:both",
    )
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-operator-and-learner",
        email="operator-and-learner@example.com",
    )
    assert verify.status_code == 200, verify.text
    monkeypatch.setattr(operator_otp_service, "_generate_otp_code", lambda: "898989")
    raw_client.post("/operator/auth/otp/request", json={"email": "ops@borderless.com"})
    opened = raw_client.post(
        "/operator/auth/otp/verify",
        json={"email": "ops@borderless.com", "code": "898989"},
    )
    assert opened.status_code == 200, opened.text
    me = raw_client.get("/operator/me")
    assert me.status_code == 200, me.text


def test_cookie_secure_outside_local(
    raw_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "env", "production")
    verify = _otp_promote(
        raw_client,
        monkeypatch,
        external_id="user-secure-cookie",
        email="secure-cookie@example.com",
    )
    assert verify.status_code == 200, verify.text
    header = _cookie_header(verify, COOKIE)
    assert "secure" in header.lower()
    assert "path=/career-forge" in header.lower()
