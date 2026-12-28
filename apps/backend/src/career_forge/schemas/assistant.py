"""What Tutor and Mentor share: the conversation, and when it is paused."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from career_forge.schemas.common import FreeText
from career_forge.schemas.validation import Modality

Assistant = Literal["tutor", "mentor"]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class PausedBy(BaseModel):
    """The open official attempt that pauses both assistants."""

    roadmap_id: uuid.UUID | None = None
    node_id: str
    node_title: str
    modality: Modality
    opened_at: datetime


class Memory(BaseModel):
    """Earlier turns given to the model, and the last one it saw."""

    messages: list[ChatMessage] = Field(default_factory=list)
    last_id: int | None = None


class ConversationSummary(BaseModel):
    """One conversation in her history, without what was said."""

    id: str
    assistant: Assistant
    roadmap_id: uuid.UUID | None = None
    roadmap_title: str | None = Field(default=None, description="None before her first Roadmap")
    node_id: str | None = None
    node_title: str | None = None
    archived: bool = Field(
        default=False, description="From before conversations were kept by Roadmap",
    )
    messages: int
    last_at: datetime


class ConversationList(BaseModel):
    items: list[ConversationSummary] = Field(default_factory=list)


class Conversation(BaseModel):
    id: str | None = Field(default=None, description="To delete it. None while empty or paused")
    messages: list[ChatMessage] = Field(default_factory=list)
    paused_by: PausedBy | None = None


class AssistantRequest(BaseModel):
    """One message. The server holds the earlier ones."""

    user_id: str = "demo-ana"
    message: FreeText = Field(min_length=1, max_length=4000)
    roadmap_id: uuid.UUID | None = Field(
        default=None, description="Roadmap on screen; the active one when omitted",
    )

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            msg = "message cannot be empty"
            raise ValueError(msg)
        return stripped
