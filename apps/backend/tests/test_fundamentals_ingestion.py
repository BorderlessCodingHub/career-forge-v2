"""LABS01-224 — Fundamentals ingestion contract.

Seam: assess_section(section_dir) → ready, or missing chapter / lab / study_guide / checkpoint / canonical_source.
Seam: FundamentalsManifest and FundamentalsSectionMeta accept chapters as the canonical source.
Seam: locale editions still load beside an empty manifest.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from career_forge.schemas.fundamentals_ingestion import (
    FundamentalsManifest,
    FundamentalsSectionMeta,
)
from career_forge.services.fundamentals_ingestion import assess_section

_SECTION_META = {
    "id": "rag.m01.c01",
    "title": "What this chapter is about",
    "order": 1,
    "module": "rag.m01",
    "checkpoint_id": "rag.m01",
    "source_chapter": "chapters/rag.m01.c01.md",
    "lab_path": "lab/",
    "study_guide_path": "study-guide.md",
    "study_session_count": 3,
}


def _write_section(
    root: Path,
    *,
    chapter: bool = True,
    lab: bool = True,
    study_guide: bool = True,
    checkpoint: bool = True,
) -> Path:
    section = root / "rag.m01.c01"
    section.mkdir()
    if chapter:
        (section / "chapter.md").write_text("# What this chapter is about\n\nOne paragraph.\n", encoding="utf-8")
    if study_guide:
        (section / "study-guide.md").write_text("# Study\n\nThree sessions.\n", encoding="utf-8")
    if lab:
        lab_dir = section / "lab"
        lab_dir.mkdir()
        (lab_dir / "README.md").write_text("Run the lab.\n", encoding="utf-8")
    meta = dict(_SECTION_META)
    if not checkpoint:
        meta.pop("checkpoint_id")
    (section / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    return section


def test_section_is_ready_when_chapter_lab_study_guide_and_checkpoint_are_present(tmp_path: Path) -> None:
    section = _write_section(tmp_path)

    report = assess_section(section)

    assert report.ready is True
    assert report.missing == []


def test_section_is_not_ready_when_the_lab_is_missing(tmp_path: Path) -> None:
    section = _write_section(tmp_path, lab=False)

    report = assess_section(section)

    assert report.ready is False
    assert report.missing == ["lab"]


def test_section_is_not_ready_when_the_study_guide_is_missing(tmp_path: Path) -> None:
    section = _write_section(tmp_path, study_guide=False)

    report = assess_section(section)

    assert report.ready is False
    assert report.missing == ["study_guide"]


def test_section_is_not_ready_when_the_checkpoint_is_missing(tmp_path: Path) -> None:
    section = _write_section(tmp_path, checkpoint=False)

    report = assess_section(section)

    assert report.ready is False
    assert report.missing == ["checkpoint"]


def test_section_is_not_ready_when_the_chapter_is_missing(tmp_path: Path) -> None:
    section = _write_section(tmp_path, chapter=False)

    report = assess_section(section)

    assert report.ready is False
    assert report.missing == ["chapter"]


def test_section_meta_records_a_chapter_file_as_the_canonical_source() -> None:
    meta = FundamentalsSectionMeta.model_validate(_SECTION_META)

    assert meta.source_chapter == "chapters/rag.m01.c01.md"
    assert meta.checkpoint_id == "rag.m01"
    assert meta.lab_path == "lab/"
    assert meta.study_guide_path == "study-guide.md"


def test_section_meta_rejects_the_consolidated_volume_as_source() -> None:
    for source_chapter in ("VOLUME-CONSOLIDATED.md", "chapters/VOLUME-CONSOLIDATED.md"):
        consolidated = dict(_SECTION_META)
        consolidated["source_chapter"] = source_chapter
        with pytest.raises(ValidationError):
            FundamentalsSectionMeta.model_validate(consolidated)


def test_manifest_accepts_chapters_as_canonical_source_with_no_sections() -> None:
    manifest = FundamentalsManifest.model_validate(
        {
            "goal_id": "rag-engineer",
            "canonical_source": "chapters",
            "sections": [],
        }
    )

    assert manifest.goal_id == "rag-engineer"
    assert manifest.canonical_source == "chapters"
    assert manifest.sections == []


def test_manifest_rejects_a_canonical_source_other_than_chapters() -> None:
    with pytest.raises(ValidationError):
        FundamentalsManifest.model_validate(
            {
                "goal_id": "rag-engineer",
                "canonical_source": "VOLUME-CONSOLIDATED",
                "sections": [],
            }
        )


def test_section_is_not_ready_when_meta_points_at_the_consolidated_file(tmp_path: Path) -> None:
    section = _write_section(tmp_path)
    meta = json.loads((section / "meta.json").read_text(encoding="utf-8"))
    meta["source_chapter"] = "VOLUME-CONSOLIDATED.md"
    (section / "meta.json").write_text(json.dumps(meta), encoding="utf-8")

    report = assess_section(section)

    assert report.ready is False
    assert report.missing == ["canonical_source"]


def test_section_is_ready_when_the_lab_is_a_zip_archive(tmp_path: Path) -> None:
    section = _write_section(tmp_path, lab=False)
    meta = json.loads((section / "meta.json").read_text(encoding="utf-8"))
    meta["lab_path"] = "lab.zip"
    (section / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    (section / "lab.zip").write_bytes(b"PK\x03\x04lab")

    report = assess_section(section)

    assert report.ready is True
    assert report.missing == []


def test_section_is_not_ready_when_the_lab_archive_is_empty(tmp_path: Path) -> None:
    section = _write_section(tmp_path, lab=False)
    meta = json.loads((section / "meta.json").read_text(encoding="utf-8"))
    meta["lab_path"] = "lab.zip"
    (section / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    (section / "lab.zip").write_bytes(b"")

    report = assess_section(section)

    assert report.ready is False
    assert report.missing == ["lab"]


def test_shipped_rag_engineer_manifest_lists_no_sections_yet() -> None:
    from career_forge.paths import fundamentals_content_dir

    path = fundamentals_content_dir() / "rag-engineer" / "manifest.json"
    manifest = FundamentalsManifest.model_validate_json(path.read_text(encoding="utf-8"))

    assert manifest.goal_id == "rag-engineer"
    assert manifest.canonical_source == "chapters"
    assert manifest.sections == []


def test_shipped_locale_editions_still_load_beside_an_empty_manifest() -> None:
    from career_forge.services.fundamentals import load_fundamentals

    english = load_fundamentals("rag-engineer", "en")
    portuguese = load_fundamentals("rag-engineer", "pt-BR")

    assert english is not None
    assert portuguese is not None
    assert english.locale == "en"
    assert portuguese.locale == "pt-BR"
    assert english.body_markdown.startswith(
        "A production RAG system retrieves passages first, then asks the model to answer from those passages.\n"
    )
    assert portuguese.body_markdown.startswith(
        "Um sistema de RAG em produção recupera passagens primeiro e só então "
        "pede ao modelo que responda a partir dessas passagens.\n"
    )
    assert "goal_id:" not in english.body_markdown
    assert "goal_id:" not in portuguese.body_markdown
