"""Fundamentals section metadata and readiness (LABS01-224).

A section is one chapter. Its canonical theory is a file under ``chapters/``.
``VOLUME-CONSOLIDATED.md`` is an audit copy and is not a ``source_chapter``.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

BlueprintPart = Literal["chapter", "lab", "study_guide", "checkpoint", "canonical_source"]
FundamentalsGoalId = Literal["rag-engineer", "agent-engineer", "llm-evals", "fine-tuning"]
LabPath = Literal["lab/", "lab.zip"]


class SectionReadiness(BaseModel):
    """Whether one section directory meets the Chapter + Lab + Study Guide + Checkpoint blueprint."""

    ready: bool
    missing: list[BlueprintPart] = Field(default_factory=list)


class FundamentalsSectionRecord(BaseModel):
    """One ordered row in a goal manifest. Bodies stay in the section directory."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    order: int = Field(ge=1)
    module: str = Field(min_length=1)
    checkpoint_id: str = Field(min_length=1)

    @field_validator("id", "title", "module", "checkpoint_id", mode="before")
    @classmethod
    def strip_text(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class FundamentalsSectionMeta(FundamentalsSectionRecord):
    """File pointers for one section. Chapter and study-guide prose are not fields here."""

    source_chapter: str = Field(min_length=1)
    lab_path: LabPath
    study_guide_path: Literal["study-guide.md"]
    study_session_count: int | None = Field(default=None, ge=1)

    @field_validator("source_chapter")
    @classmethod
    def source_is_a_chapter_file(cls, value: str) -> str:
        normalized = value.replace("\\", "/").strip()
        parts = normalized.split("/")
        filename = parts[1] if len(parts) == 2 else ""
        chapter_file = len(parts) == 2 and parts[0] == "chapters" and filename.endswith(".md")
        if not chapter_file or filename == "VOLUME-CONSOLIDATED.md":
            raise ValueError("source_chapter is a markdown file under chapters/")
        return normalized


class FundamentalsManifest(BaseModel):
    """Ordered sections for one Goal. ``canonical_source`` is ``chapters``."""

    model_config = ConfigDict(extra="forbid")

    goal_id: FundamentalsGoalId
    canonical_source: Literal["chapters"]
    sections: list[FundamentalsSectionRecord]
