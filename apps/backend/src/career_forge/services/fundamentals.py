"""Load one Fundamentals edition from git. A forge does not write it (ADR-010)."""

from __future__ import annotations

import json
from pathlib import Path

from pydantic import ValidationError

from career_forge.errors import NotFoundError
from career_forge.paths import fundamentals_content_dir
from career_forge.schemas.fundamentals import (
    FundamentalsGuide,
    FundamentalsGuideSection,
    FundamentalsLocale,
)
from career_forge.schemas.fundamentals_ingestion import FundamentalsManifest

GOAL_IDS = ("rag-engineer", "agent-engineer", "llm-evals", "fine-tuning")


class FundamentalsNotFoundError(NotFoundError):
    """This Goal has no edition the learner can read."""


def _strip_frontmatter(raw: str) -> str:
    text = raw.lstrip("\ufeff")
    if not text.startswith("---"):
        body = text.strip()
        return f"{body}\n" if body else ""
    rest = text[3:]
    if rest.startswith("\n"):
        rest = rest[1:]
    closing = rest.find("\n---")
    if closing < 0:
        body = text.strip()
        return f"{body}\n" if body else ""
    body = rest[closing + 4 :].strip()
    return f"{body}\n" if body else ""


def _edition(goal_id: str, locale: str) -> str | None:
    path = fundamentals_content_dir() / goal_id / f"{locale}.md"
    if not path.is_file():
        return None
    body = _strip_frontmatter(path.read_text(encoding="utf-8"))
    if not body.strip():
        return None
    return body


def _chapter_sections(goal_id: str) -> list[FundamentalsGuideSection] | None:
    """Published chapter bodies from manifest order, or None to use locale editions."""
    root = fundamentals_content_dir() / goal_id
    manifest_path = root / "manifest.json"
    if not manifest_path.is_file():
        return None
    try:
        payload = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest = FundamentalsManifest.model_validate(payload)
    except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValidationError):
        return None
    if manifest.goal_id != goal_id or not manifest.sections:
        return None

    sections: list[FundamentalsGuideSection] = []
    for record in sorted(manifest.sections, key=lambda row: row.order):
        chapter_path = root / "sections" / record.id / "chapter.md"
        body = _read_chapter_body(chapter_path)
        if body is None:
            return None
        sections.append(
            FundamentalsGuideSection(
                id=record.id,
                title=record.title,
                order=record.order,
                body_markdown=body,
            )
        )
    return sections or None


def _read_chapter_body(path: Path) -> str | None:
    if not path.is_file():
        return None
    try:
        body = _strip_frontmatter(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError):
        return None
    if not body.strip():
        return None
    return body


def _compose_body(sections: list[FundamentalsGuideSection]) -> str:
    parts = [section.body_markdown.rstrip() for section in sections]
    return "\n\n".join(parts) + "\n"


def load_fundamentals(goal_id: str, locale: FundamentalsLocale) -> FundamentalsGuide | None:
    """Return chapter sections when published; otherwise the locale edition.

    Locale editions remain the fallback when a Goal has no usable manifest
    sections. Chapter volumes are authored in English today, so a section
    reading is served as ``en`` even when the learner asked for ``pt-BR``.
    """
    if goal_id not in GOAL_IDS:
        return None

    chapters = _chapter_sections(goal_id)
    if chapters is not None:
        return FundamentalsGuide(
            goal_id=goal_id,
            locale="en",
            body_markdown=_compose_body(chapters),
            sections=chapters,
        )

    other: FundamentalsLocale = "en" if locale == "pt-BR" else "pt-BR"
    for served in (locale, other):
        body = _edition(goal_id, served)
        if body is not None:
            return FundamentalsGuide(
                goal_id=goal_id,
                locale=served,
                body_markdown=body,
                sections=[],
            )
    return None


def list_published_goal_ids() -> list[str]:
    """Catalog order. A Goal is published when either locale has an edition."""
    published: list[str] = []
    for goal_id in GOAL_IDS:
        if load_fundamentals(goal_id, "en") is not None:
            published.append(goal_id)
    return published


def require_fundamentals(goal_id: str, locale: FundamentalsLocale) -> FundamentalsGuide:
    guide = load_fundamentals(goal_id, locale)
    if guide is None:
        raise FundamentalsNotFoundError("fundamentals guide not found")
    return guide
