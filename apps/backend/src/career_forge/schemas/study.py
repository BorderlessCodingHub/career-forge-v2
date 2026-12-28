"""Study desk contracts (LABS01-251)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, model_validator

from career_forge.schemas.common import FreeText
from career_forge.schemas.assistant import PausedBy
from career_forge.schemas.roadmap import RoadmapNode

StudySection = Literal["practice", "concepts", "references", "evidence"]
EvidenceKind = Literal["explanation", "code", "result", "link"]
SensitiveKind = Literal["secret", "email", "phone", "document", "card"]


class EvidencePick(BaseModel):
    """What she lets out. Text that looks sensitive is hidden unless revealed."""

    evidence_ids: list[uuid.UUID] = Field(default_factory=list, max_length=20)
    reveal_ids: list[uuid.UUID] = Field(
        default_factory=list, max_length=20, description="Evidence she sends without hiding",
    )


class SensitiveFinding(BaseModel):
    kind: SensitiveKind
    text: str


class StudyWhere(BaseModel):
    """The Node, on the Roadmap on screen or the active one."""

    user_id: str = "demo-ana"
    roadmap_id: uuid.UUID | None = None
    node_id: str = Field(min_length=1)


class StudyPosition(BaseModel):
    section: StudySection
    reference_id: str | None = None
    focus: bool = False


class StudyPositionUpdate(StudyWhere):
    section: StudySection
    reference_id: str | None = None
    focus: bool | None = Field(default=None, description="Unchanged when omitted")


class FundamentalsChapterLink(BaseModel):
    goal_id: str
    section_id: str
    title: str
    lab_available: bool


class StudyDesk(BaseModel):
    roadmap_id: uuid.UUID | None = None
    roadmap_title: str
    goal_id: str | None = None
    active: bool = Field(description="Whether the Coding agent works on this Roadmap")
    node: RoadmapNode
    position: StudyPosition | None = None
    chapters: list[FundamentalsChapterLink] = Field(default_factory=list)
    paused_by: PausedBy | None = None


class EvidenceDraft(BaseModel):
    kind: EvidenceKind
    title: FreeText = Field(default="", max_length=160)
    body: FreeText = Field(min_length=1, max_length=20_000)

    @model_validator(mode="after")
    def check_body(self) -> EvidenceDraft:
        self.title = self.title.strip()
        if not self.body.strip():
            msg = "evidence cannot be empty"
            raise ValueError(msg)
        if self.kind == "link":
            self.body = self.body.strip()
            url = urlsplit(self.body)
            if url.scheme not in ("http", "https") or not url.hostname:
                msg = "a link starts with http:// or https://"
                raise ValueError(msg)
        return self


class EvidenceCreate(StudyWhere, EvidenceDraft):
    pass


class Evidence(BaseModel):
    id: uuid.UUID
    node_id: str
    node_title: str | None = Field(default=None, description="When a whole Roadmap is listed")
    kind: EvidenceKind
    title: str
    body: str
    updated_at: datetime
    sensitive: list[SensitiveFinding] = Field(
        default_factory=list, description="What looks like a secret or personal data",
    )


class EvidenceList(BaseModel):
    evidence: list[Evidence] = Field(default_factory=list)
    previous: list[Evidence] = Field(
        default_factory=list, description="Saved before she had a Roadmap",
    )
