"""Learner agent credential HTTP shapes (LABS01-234)."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AgentCredentialCreate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=1, max_length=80)
    password: str | None = None
    code: str | None = None


class AgentCredentialCreated(BaseModel):
    id: uuid.UUID
    name: str
    secret: str


class AgentCredentialSummary(BaseModel):
    id: uuid.UUID
    name: str
    created_at: datetime


class AgentCredentialList(BaseModel):
    credentials: list[AgentCredentialSummary]


class AgentCredentialProofSent(BaseModel):
    expires_in: int


class AgentCredentialIdentity(BaseModel):
    id: uuid.UUID
    name: str
