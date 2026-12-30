"""MCP is the only Coding agent door for the four acts."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from career_forge.db.models.user import User
from career_forge.db.session import get_db, off_loop
from career_forge.errors import (
    BadRequestError,
    ChecklistItemNotFoundError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
)
from career_forge.services import agent_roadmap as agent_roadmap_service
from career_forge.services.coding_agent_oauth import authenticate_access
from career_forge.services.learner_agent_credential import (
    LearnerAgentCredentialRejected,
    authenticate_secret,
    record_use,
)
from career_forge.services.teach_next_node import teach_next_node

router = APIRouter()

_TOOLS = (
    {
        "name": "list_roadmaps",
        "description": "List saved Roadmaps. The list does not switch the active Roadmap.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "read_roadmap",
        "description": "Read the active Roadmap as the product shows it.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "set_checklist_item",
        "description": (
            "Mark or unmark one Task or one Reference on a Node that is not locked. "
            "roadmap_id is the one read_roadmap returned."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "roadmap_id": {"type": "string"},
                "node_id": {"type": "string"},
                "item_type": {"type": "string", "enum": ["task", "reference"]},
                "item_id": {"type": "string"},
                "done": {"type": "boolean"},
            },
            "required": ["roadmap_id", "node_id", "item_type", "item_id", "done"],
            "additionalProperties": False,
        },
    },
    {
        "name": "teach_next_node",
        "description": (
            "Return the skill for the Next Node, or for the open Node she chose. "
            "Call this only after the learner asks to be taught. Send node_id only when "
            "she named another Node. Her choice does not change the Next Node."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {"node_id": {"type": "string"}},
            "additionalProperties": False,
        },
    },
)


def _bearer(request: Request) -> str:
    header = request.headers.get("authorization") or request.headers.get("Authorization")
    if not header or not header.lower().startswith("bearer "):
        raise LearnerAgentCredentialRejected()
    token = header[7:].strip()
    if not token:
        raise LearnerAgentCredentialRejected()
    return token


def _result(call_id: object, payload: object) -> JSONResponse:
    return JSONResponse(content={"jsonrpc": "2.0", "id": call_id, "result": payload})


def _tool_success(payload: object) -> dict[str, object]:
    return {
        "content": [{"type": "text", "text": json.dumps(payload, ensure_ascii=False)}],
        "structuredContent": payload,
        "isError": False,
    }


def _tool_error(message: str) -> dict[str, object]:
    return {
        "content": [{"type": "text", "text": message}],
        "isError": True,
    }


_TOOL_ERRORS = (
    NotFoundError,
    ForbiddenError,
    BadRequestError,
    ChecklistItemNotFoundError,
    ConflictError,
)


def _tool_payload(
    session: Session,
    external_id: str,
    name: str,
    arguments: dict[str, Any],
    client_name: str,
) -> object:
    if name == "list_roadmaps":
        return {
            "roadmaps": [
                item.model_dump(mode="json")
                for item in agent_roadmap_service.list_saved_roadmaps(session, external_id)
            ],
        }
    if name == "read_roadmap":
        return agent_roadmap_service.for_agent(
            session, external_id, agent_roadmap_service.read_active_roadmap(session, external_id),
        )
    if name == "set_checklist_item":
        item_type = arguments.get("item_type")
        if item_type not in ("task", "reference"):
            raise BadRequestError("item_type is task or reference")
        updated = agent_roadmap_service.update_checklist_item(
            session,
            external_id,
            str(arguments.get("node_id") or ""),
            item_type,
            str(arguments.get("item_id") or ""),
            bool(arguments.get("done")),
            roadmap_id=str(arguments.get("roadmap_id") or ""),
        )
        return agent_roadmap_service.for_agent(session, external_id, updated)
    if name == "teach_next_node":
        return teach_next_node(
            session, external_id, client_name, str(arguments.get("node_id") or "") or None,
        )
    return JSONResponse(
        status_code=400,
        content={"jsonrpc": "2.0", "error": {"code": -32601, "message": "Unknown tool"}},
    )


def _caller(session: Session, token: str) -> tuple[str, str]:
    """The Email identity and the client name on this credential."""
    if token.startswith("cfag_"):
        row = authenticate_secret(session, token)
        user = session.get(User, row.user_id)
        if user is None or not user.external_id:
            raise LearnerAgentCredentialRejected()
        record_use(session, row)
        return user.external_id, row.name
    credential, external_id = authenticate_access(session, token)
    record_use(session, credential)
    return external_id, credential.name


def _unauthorized() -> JSONResponse:
    return JSONResponse({"error": "invalid_token"}, status_code=401)


@router.post("/mcp")
async def post_mcp(request: Request, db: Session = Depends(get_db)) -> JSONResponse:
    return await off_loop(_answer, request, await request.body(), db)


def _answer(request: Request, body: bytes, db: Session) -> JSONResponse:
    try:
        external_id, client_name = _caller(db, _bearer(request))
    except LearnerAgentCredentialRejected:
        return _unauthorized()
    try:
        message = json.loads(body.decode("utf-8"))
    except json.JSONDecodeError:
        return JSONResponse(
            status_code=400,
            content={"jsonrpc": "2.0", "error": {"code": -32700, "message": "Parse error"}},
        )
    if not isinstance(message, dict):
        return JSONResponse(
            status_code=400,
            content={"jsonrpc": "2.0", "error": {"code": -32600, "message": "Invalid request"}},
        )
    method = message.get("method")
    call_id = message.get("id")
    if method == "notifications/initialized":
        return JSONResponse(status_code=202, content=None)
    if method == "initialize":
        return _result(
            call_id,
            {
                "protocolVersion": "2025-03-26",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "Career Forge", "version": "1"},
            },
        )
    if method == "tools/list":
        return _result(call_id, {"tools": list(_TOOLS)})
    if method == "tools/call":
        params = message.get("params")
        if not isinstance(params, dict):
            params = {}
        name = str(params.get("name") or "")
        arguments = params.get("arguments")
        if not isinstance(arguments, dict):
            arguments = {}
        try:
            payload = _tool_payload(db, external_id, name, arguments, client_name)
        except _TOOL_ERRORS as exc:
            return _result(call_id, _tool_error(str(exc)))
        if isinstance(payload, JSONResponse):
            return payload
        return _result(call_id, _tool_success(payload))
    return JSONResponse(
        status_code=400,
        content={"jsonrpc": "2.0", "id": call_id, "error": {"code": -32601, "message": "Method not found"}},
    )
