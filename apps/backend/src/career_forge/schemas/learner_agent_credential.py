"""Learner agent credential HTTP shapes (LABS01-234)."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class AgentCredentialSummary(BaseModel):
    id: uuid.UUID
    name: str
    created_at: datetime
    last_used_at: datetime | None = None


class AgentCredentialList(BaseModel):
    credentials: list[AgentCredentialSummary]


class AgentCredentialIdentity(BaseModel):
    id: uuid.UUID
    name: str


class AgentCredentialCreate(BaseModel):
    name: str


class AgentCredentialCreated(BaseModel):
    id: uuid.UUID
    name: str
    secret: str
    created_at: datetime
