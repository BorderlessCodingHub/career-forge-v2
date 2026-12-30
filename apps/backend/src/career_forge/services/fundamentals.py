"""Load one Fundamentals edition from git. A forge does not write it (ADR-010)."""

from __future__ import annotations

import io
import json
import re
import zipfile
from dataclasses import dataclass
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
from career_forge.schemas.study import FundamentalsChapterLink

GOAL_IDS = ("rag-engineer", "agent-engineer", "llm-evals", "fine-tuning")
_SECTION_ID = re.compile(r"^[a-z][a-z0-9]*(?:\.[a-z0-9]+)+$")


class FundamentalsNotFoundError(NotFoundError):
    """This Goal has no edition the learner can read."""


class FundamentalsLabNotFoundError(NotFoundError):
    """This section has no lab the learner can download."""


@dataclass(frozen=True)
class FundamentalsLabDownload:
    """Zip bytes or an on-disk archive for one section lab."""

    filename: str
    path: Path | None = None
    content: bytes | None = None

    @property
    def media_type(self) -> str:
        return "application/zip"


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
        section_dir = root / "sections" / record.id
        sections.append(
            FundamentalsGuideSection(
                id=record.id,
                title=record.title,
                order=record.order,
                body_markdown=body,
                lab_available=_lab_present(section_dir),
            )
        )
    return sections or None


def chapters_for_skill(node_id: str) -> list[FundamentalsChapterLink]:
    """Chapters an editor linked to this skill id. A similar title is not a link."""
    root = fundamentals_content_dir()
    links = json.loads((root / "skills.json").read_text(encoding="utf-8"))
    for goal_id, skills in links.items():
        wanted = skills.get(node_id)
        if not wanted:
            continue
        manifest = FundamentalsManifest.model_validate_json(
            (root / goal_id / "manifest.json").read_text(encoding="utf-8"),
        )
        titles = {section.id: section.title for section in manifest.sections}
        return [
            FundamentalsChapterLink(
                goal_id=goal_id,
                section_id=section_id,
                title=titles[section_id],
                lab_available=_lab_present(root / goal_id / "sections" / section_id),
            )
            for section_id in wanted
        ]
    return []


def lab_download_filename(section_id: str) -> str:
    return f"career-forge-{section_id}-lab.zip"


def _lab_present(section_dir: Path) -> bool:
    lab_dir = section_dir / "lab"
    if lab_dir.is_dir() and any(path.is_file() for path in lab_dir.rglob("*")):
        return True
    archive = section_dir / "lab.zip"
    return archive.is_file() and archive.stat().st_size > 0


def _section_dir(goal_id: str, section_id: str) -> Path | None:
    if goal_id not in GOAL_IDS or not _SECTION_ID.fullmatch(section_id):
        return None
    path = fundamentals_content_dir() / goal_id / "sections" / section_id
    if not path.is_dir():
        return None
    # Reject path escape if section_id somehow resolved outside sections/.
    try:
        path.resolve().relative_to(
            (fundamentals_content_dir() / goal_id / "sections").resolve()
        )
    except ValueError:
        return None
    return path


def _zip_lab_directory(lab_dir: Path, archive_root: str) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for file_path in sorted(path for path in lab_dir.rglob("*") if path.is_file()):
            relative = file_path.relative_to(lab_dir).as_posix()
            archive.write(file_path, f"{archive_root}/{relative}")
    return buffer.getvalue()


def require_lab_download(goal_id: str, section_id: str) -> FundamentalsLabDownload:
    section_dir = _section_dir(goal_id, section_id)
    if section_dir is None or not _lab_present(section_dir):
        raise FundamentalsLabNotFoundError("fundamentals lab not found")

    filename = lab_download_filename(section_id)
    archive = section_dir / "lab.zip"
    if archive.is_file() and archive.stat().st_size > 0:
        return FundamentalsLabDownload(filename=filename, path=archive)

    lab_dir = section_dir / "lab"
    root_name = filename.removesuffix(".zip")
    return FundamentalsLabDownload(
        filename=filename,
        content=_zip_lab_directory(lab_dir, root_name),
    )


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
