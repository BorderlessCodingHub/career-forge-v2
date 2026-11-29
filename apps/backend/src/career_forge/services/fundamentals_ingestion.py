"""Check one Fundamentals section directory against the ingestion blueprint."""

from __future__ import annotations

import json
from pathlib import Path

from pydantic import ValidationError

from career_forge.schemas.fundamentals_ingestion import (
    BlueprintPart,
    FundamentalsSectionMeta,
    SectionReadiness,
)


def assess_section(section_dir: Path) -> SectionReadiness:
    """A section is ready when chapter, lab, study guide, and checkpoint are present."""
    missing: list[BlueprintPart] = []
    if not _nonempty_file(section_dir / "chapter.md"):
        missing.append("chapter")
    if not _lab_present(section_dir):
        missing.append("lab")
    if not _nonempty_file(section_dir / "study-guide.md"):
        missing.append("study_guide")
    missing.extend(_meta_gaps(section_dir / "meta.json"))
    return SectionReadiness(ready=not missing, missing=missing)


def _nonempty_file(path: Path) -> bool:
    if not path.is_file():
        return False
    return bool(path.read_text(encoding="utf-8").strip())


def _lab_present(section_dir: Path) -> bool:
    lab_dir = section_dir / "lab"
    if lab_dir.is_dir() and any(path.is_file() for path in lab_dir.rglob("*")):
        return True
    archive = section_dir / "lab.zip"
    return archive.is_file() and archive.stat().st_size > 0


def _meta_gaps(meta_path: Path) -> list[BlueprintPart]:
    if not meta_path.is_file():
        return ["checkpoint"]
    try:
        payload = json.loads(meta_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return ["checkpoint"]
    if not isinstance(payload, dict):
        return ["checkpoint"]
    try:
        FundamentalsSectionMeta.model_validate(payload)
    except ValidationError as exc:
        fields = {err["loc"][0] for err in exc.errors() if err["loc"]}
        gaps: list[BlueprintPart] = []
        if "checkpoint_id" in fields:
            gaps.append("checkpoint")
        if "source_chapter" in fields:
            gaps.append("canonical_source")
        if gaps:
            return gaps
        raise
    return []
