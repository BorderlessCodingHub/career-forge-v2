"""Coding agent connect. The browser access JWT is not the claim."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from career_forge.db.session import get_db
from career_forge.services.coding_agent_connect import open_visit

router = APIRouter()


class CodingAgentConnectOpen(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=1, max_length=80)


class CodingAgentConnectOpened(BaseModel):
    id: str
    name: str
    claim: str
    visit_path: str


@router.post("/connect", response_model=CodingAgentConnectOpened)
def post_coding_agent_connect(
    body: CodingAgentConnectOpen,
    db: Session = Depends(get_db),
) -> CodingAgentConnectOpened:
    row, claim = open_visit(db, name=body.name)
    return CodingAgentConnectOpened(
        id=str(row.id),
        name=row.name,
        claim=claim,
        visit_path=f"/coding-agent/connect/{row.id}",
    )
