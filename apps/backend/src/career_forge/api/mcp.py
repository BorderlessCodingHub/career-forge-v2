"""MCP is the only Coding agent door for the three acts."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from career_forge.api.oauth_metadata import public_base
from career_forge.db.session import get_db
from career_forge.errors import BadRequestError
from career_forge.services import agent_roadmap as agent_roadmap_service
from career_forge.services.coding_agent_oauth import authenticate_access
from career_forge.services.learner_agent_credential import LearnerAgentCredentialRejected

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
        "description": "Mark or unmark one Task or one Reference on a Node that is not locked.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "node_id": {"type": "string"},
                "item_type": {"type": "string", "enum": ["task", "reference"]},
                "item_id": {"type": "string"},
                "done": {"type": "boolean"},
            },
            "required": ["node_id", "item_type", "item_id", "done"],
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


def _tool_payload(session: Session, external_id: str, name: str, arguments: dict[str, Any]) -> object:
    if name == "list_roadmaps":
        return {
            "roadmaps": [
                item.model_dump(mode="json")
                for item in agent_roadmap_service.list_saved_roadmaps(session, external_id)
            ],
        }
    if name == "read_roadmap":
        return agent_roadmap_service.read_active_roadmap(session, external_id).model_dump(mode="json")
    if name == "set_checklist_item":
        item_type = arguments.get("item_type")
        if item_type not in ("task", "reference"):
            raise BadRequestError("item_type is task or reference")
        return agent_roadmap_service.update_checklist_item(
            session,
            external_id,
            str(arguments.get("node_id") or ""),
            item_type,
            str(arguments.get("item_id") or ""),
            bool(arguments.get("done")),
        ).model_dump(mode="json")
    return JSONResponse(
        status_code=400,
        content={"jsonrpc": "2.0", "error": {"code": -32601, "message": "Unknown tool"}},
    )


def _unauthorized(request: Request) -> JSONResponse:
    metadata = f"{public_base(request)}/.well-known/oauth-protected-resource"
    return JSONResponse(
        {"error": "invalid_token"},
        status_code=401,
        headers={"WWW-Authenticate": f'Bearer resource_metadata="{metadata}"'},
    )


@router.post("/mcp")
async def post_mcp(request: Request, db: Session = Depends(get_db)) -> JSONResponse:
    try:
        external_id = authenticate_access(db, _bearer(request))[1]
    except LearnerAgentCredentialRejected:
        return _unauthorized(request)
    try:
        message = json.loads((await request.body()).decode("utf-8"))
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
        payload = _tool_payload(db, external_id, name, arguments)
        if isinstance(payload, JSONResponse):
            return payload
        return _result(call_id, payload)
    return JSONResponse(
        status_code=400,
        content={"jsonrpc": "2.0", "id": call_id, "error": {"code": -32601, "message": "Method not found"}},
    )
