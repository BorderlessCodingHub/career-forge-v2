"""Her text and her links stay out of logs and error reports (LABS01-251)."""

from __future__ import annotations

import asyncio

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel, ValidationError
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from career_forge import sentry_setup
from career_forge.ai.llm.client import StructuredLlmClient
from career_forge.ai.llm.errors import LlmError
from career_forge.db.session import SessionLocal
from career_forge.schemas.assistant import AssistantRequest
from career_forge.schemas.diagnosis_interview import InterviewAnswer
from career_forge.schemas.study import EvidenceDraft
from career_forge.schemas.validation import ValidationAnswer


def test_a_database_error_does_not_carry_her_text() -> None:
    with SessionLocal() as session, pytest.raises(DBAPIError) as failed:
        session.execute(text("SELECT CAST(:body AS text) || missing_column"), {"body": "HER WORDS"})
    assert "HER WORDS" not in str(failed.value)


@pytest.mark.parametrize(
    ("schema", "fields"),
    [
        (EvidenceDraft, {"kind": "code", "body": "a\x00b"}),
        (EvidenceDraft, {"kind": "code", "title": "a\x00b", "body": "x"}),
        (AssistantRequest, {"message": "a\x00b"}),
        (InterviewAnswer, {"question_id": "q", "text": "a\x00b"}),
        (ValidationAnswer, {"question_id": "q", "answer": "a\x00b"}),
    ],
)
def test_text_the_database_cannot_hold_is_refused(
    schema: type[BaseModel], fields: dict[str, str],
) -> None:
    with pytest.raises(ValidationError):
        schema.model_validate(fields)


def test_the_name_and_the_objective_refuse_it_too(client: TestClient) -> None:
    for body in ({"display_name": "a\x00b"}, {"motivation": "a\x00b"}):
        assert client.patch("/me/profile", json=body).status_code == 422, body


class _Answer(BaseModel):
    value: int


class _Chat:
    def __init__(self, result: object) -> None:
        self.result = result

    def with_structured_output(self, *_: object, **__: object) -> _Chat:
        return self

    async def ainvoke(self, _: object) -> object:
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


@pytest.mark.parametrize("result", [{"value": "HER WORDS"}, RuntimeError("HER WORDS")])
def test_a_refused_model_answer_is_not_logged(
    caplog: pytest.LogCaptureFixture, result: object,
) -> None:
    client = StructuredLlmClient.__new__(StructuredLlmClient)
    client._chat, client._method = _Chat(result), "json_schema"  # type: ignore[assignment]
    with pytest.raises(LlmError) as failed:
        asyncio.run(client.invoke(system="s", user="u", schema=_Answer))
    assert caplog.records and "HER WORDS" not in caplog.text
    assert all(record.exc_info is None for record in caplog.records)
    # An error report follows the chain of causes.
    assert failed.value.__cause__ is None and failed.value.__suppress_context__


def test_private_links_are_masked_in_an_error_report() -> None:
    token = "Zx9_" * 10
    event = {
        "user": {"email": "x@example.com"},
        "request": {
            "url": f"https://labs.example/public/share/{token}",
            "query_string": f"ticket={token}&page=2",
            "headers": {"Referer": f"https://labs.example/career-forge/resume/{token}?a=1"},
        },
        "breadcrumbs": {"values": [{"data": {"url": f"/account/confirm?token={token}"}}]},
        "transaction": "/public/share/{token}",
    }
    sent = sentry_setup._scrub(event, {})
    assert token not in str(sent)
    assert "user" not in sent
    assert sent["transaction"] == "/public/share/{token}"
    assert sent["request"]["query_string"].endswith("&page=2")


def test_sentry_init_accepts_the_installed_sdk_options(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sentry_setup.settings, "sentry_dsn", "https://public@example.com/1")
    sentry_setup.init_sentry()
