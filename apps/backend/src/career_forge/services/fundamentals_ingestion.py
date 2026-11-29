"""Check one Fundamentals section directory against the ingestion blueprint."""

from __future__ import annotations

import json
import os
import re
from collections.abc import Mapping
from pathlib import Path

from pydantic import ValidationError

from career_forge.schemas.fundamentals_ingestion import (
    BlueprintPart,
    FundamentalsSectionMeta,
    SectionReadiness,
)


def assess_section(section_dir: Path) -> SectionReadiness:
    """A section is ready when chapter, lab, study guide, and checkpoint are present.

    Bad or missing meta.json does not raise. ``missing`` stays in blueprint order:
    chapter, lab, study_guide, checkpoint, canonical_source.
    """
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


_UNREADABLE_META: tuple[BlueprintPart, ...] = ("checkpoint", "canonical_source")


def _meta_gaps(meta_path: Path) -> list[BlueprintPart]:
    payload = _read_meta_object(meta_path)
    if payload is None:
        return list(_UNREADABLE_META)
    try:
        FundamentalsSectionMeta.model_validate(payload)
    except ValidationError as exc:
        return _gaps_for_meta_schema(exc)
    return []


def _read_meta_object(meta_path: Path) -> dict[str, object] | None:
    if not meta_path.is_file():
        return None
    try:
        payload = json.loads(meta_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None
    if not isinstance(payload, dict):
        return None
    return payload


def _gaps_for_meta_schema(exc: ValidationError) -> list[BlueprintPart]:
    fields = {err["loc"][0] for err in exc.errors() if err["loc"]}
    gaps: list[BlueprintPart] = []
    if "checkpoint_id" in fields:
        gaps.append("checkpoint")
    if "source_chapter" in fields:
        gaps.append("canonical_source")
    if gaps:
        return gaps
    return list(_UNREADABLE_META)


_CHAPTER_ID = {
    "rag-engineer": re.compile(r"^rag\.m\d{2}\.c\d{2}$"),
    "llm-evals": re.compile(r"^eval\.m\d{2}\.c\d{2}$"),
    "agent-engineer": re.compile(r"^agent\.m\d{2}\.c\d{2}$"),
    "fine-tuning": re.compile(r"^ft\.m\d{2}\.c\d{2}$"),
}


def resolve_volume_root(goal_id: str, search_path: str | None = None) -> Path | None:
    """Return the unpacked volume for ``goal_id``, or None when it is not on disk.

    ``search_path``, or ``CAREER_FORGE_VOLUME_ROOTS`` when ``search_path`` is
    omitted, is a colon-separated list of directories. An entry may be the
    volume root or a parent of it (up to two levels). When the variable is
    unset, search ``<repo>/volumes`` and then ``~/Downloads``. None means the
    caller checks chapter ids against the goal pattern instead.
    """
    for base in _volume_search_bases(search_path):
        found = _volume_under(base, goal_id)
        if found is not None:
            return found
    return None


def _volume_search_bases(search_path: str | None) -> list[Path]:
    raw = os.environ.get("CAREER_FORGE_VOLUME_ROOTS") if search_path is None else search_path
    if raw is not None and raw.strip():
        return [Path(part) for part in raw.split(":") if part]
    if search_path is not None:
        return []
    return [_repo_root() / "volumes", Path.home() / "Downloads"]


def _repo_root() -> Path:
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "AGENTS.md").is_file() and (parent / "data").is_dir():
            return parent
    raise FileNotFoundError("repo root not found from fundamentals ingestion")


def _volume_under(base: Path, goal_id: str) -> Path | None:
    if _is_volume(base, goal_id):
        return base
    if not base.is_dir():
        return None
    for child in _subdirs(base):
        if _is_volume(child, goal_id):
            return child
        for grandchild in _subdirs(child):
            if _is_volume(grandchild, goal_id):
                return grandchild
    return None


def _is_volume(path: Path, goal_id: str) -> bool:
    chapters = path / "chapters"
    if not chapters.is_dir():
        return False
    pattern = _CHAPTER_ID[goal_id]
    stems = [
        item.stem
        for item in chapters.glob("*.md")
        if item.name != "VOLUME-CONSOLIDATED.md"
    ]
    return bool(stems) and all(pattern.fullmatch(stem) for stem in stems)


def _subdirs(path: Path) -> list[Path]:
    try:
        children = list(path.iterdir())
    except OSError:
        return []
    return sorted((child for child in children if child.is_dir()), key=lambda item: item.name)


_SESSION_COUNT_KEYS = ("study_session_count", "reading_sessions", "pedagogical_sessions")


def study_session_count_from_frontmatter(frontmatter: Mapping[str, object]) -> int | None:
    """Positive session count from chapter frontmatter, or None when it is absent.

    The first present positive integer wins, in this order: ``study_session_count``,
    ``reading_sessions``, ``pedagogical_sessions``.
    """
    for key in _SESSION_COUNT_KEYS:
        count = _positive_int(frontmatter.get(key))
        if count is not None:
            return count
    return None


def _positive_int(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    if value < 1:
        return None
    return value
