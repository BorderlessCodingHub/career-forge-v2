"""LABS01-229 — Fundamentals parity audit and go-live checklist.

Seam: FundamentalsManifest accepts each goal manifest. Catches a canonical source
other than chapters. Misses whether the section files are on disk.
Seam: assess_section(section_dir).ready. Catches a section that is missing its
chapter, lab, study guide, checkpoint, or a chapters/ source. Misses whether the
published ids cover the volume.
Seam: section ids equal the volume chapters/ directory when that unpack is present.
Catches a missing or extra chapter. Misses edits inside a chapter body; chapter
bytes are compared only when the volume file is on disk.

Go-live passes when each goal has 30 ready sections and canonical_source is chapters:
rag-engineer, llm-evals, agent-engineer, fine-tuning.
No section uses VOLUME-CONSOLIDATED as source_chapter.
chapter.md and study-guide.md are non-empty, and a lab is present.
Agent Engineering ships no study-guides/; a non-empty study-guide.md is ready.
Study-guide bytes are compared only when the volume has that file.

Seam: resolve_volume_root(goal_id). Catches a volume named by
CAREER_FORGE_VOLUME_ROOTS or found under a relative volumes/ default.
Misses chapter prose. When the call returns None, ids must match the goal
pattern; the 30-count and ready checks still run.
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

import pytest

from career_forge.paths import fundamentals_content_dir
from career_forge.schemas.fundamentals_ingestion import (
    FundamentalsManifest,
    FundamentalsSectionMeta,
)
from career_forge.services.fundamentals_ingestion import assess_section, resolve_volume_root

_EXPECTED_CHAPTER_COUNT = 30

_GOALS = ("rag-engineer", "llm-evals", "agent-engineer", "fine-tuning")

# Absent volumes still require 30 ids of the track's chapter pattern.
_CHAPTER_ID = {
    "rag-engineer": re.compile(r"^rag\.m\d{2}\.c\d{2}$"),
    "llm-evals": re.compile(r"^eval\.m\d{2}\.c\d{2}$"),
    "agent-engineer": re.compile(r"^agent\.m\d{2}\.c\d{2}$"),
    "fine-tuning": re.compile(r"^ft\.m\d{2}\.c\d{2}$"),
}


def _plant_volume(root: Path, chapter_id: str) -> Path:
    chapters = root / "chapters"
    chapters.mkdir(parents=True)
    (chapters / f"{chapter_id}.md").write_text("# chapter\n", encoding="utf-8")
    (chapters / "VOLUME-CONSOLIDATED.md").write_text("audit copy\n", encoding="utf-8")
    return root


def test_volume_root_is_taken_from_a_colon_separated_search_path(tmp_path: Path) -> None:
    rag = _plant_volume(tmp_path / "rag", "rag.m01.c01")
    evals = _plant_volume(tmp_path / "evals", "eval.m02.c03")
    search = f"{rag}:{evals}"

    assert resolve_volume_root("rag-engineer", search) == rag
    assert resolve_volume_root("llm-evals", search) == evals
    assert resolve_volume_root("fine-tuning", search) is None


def test_volume_root_is_discovered_under_a_parent_directory(tmp_path: Path) -> None:
    volume = (
        tmp_path
        / "career-forge-rag-volume-01-pedagogical-v1.2"
        / "career-forge-rag-volume-01-v1.2"
    )
    _plant_volume(volume, "rag.m06.c04")

    assert resolve_volume_root("rag-engineer", str(tmp_path)) == volume


def test_volume_root_reads_career_forge_volume_roots(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    volume = _plant_volume(tmp_path / "agents", "agent.m01.c01")
    monkeypatch.setenv("CAREER_FORGE_VOLUME_ROOTS", str(volume))

    assert resolve_volume_root("agent-engineer") == volume


def test_set_volume_roots_do_not_fall_through_when_the_volume_is_absent(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("CAREER_FORGE_VOLUME_ROOTS", str(tmp_path / "empty"))

    assert resolve_volume_root("rag-engineer") is None


def test_relative_volumes_directory_is_used_when_the_environment_is_unset(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("CAREER_FORGE_VOLUME_ROOTS", raising=False)
    repo = Path(__file__).resolve().parents[3]
    assert (repo / "AGENTS.md").is_file()
    planted = repo / "volumes"
    assert not planted.exists()
    volume = planted / "pkg" / "fine-tuning-v1.2"
    try:
        _plant_volume(volume, "ft.m03.c02")
        assert resolve_volume_root("fine-tuning") == volume
    finally:
        shutil.rmtree(planted, ignore_errors=True)


def _volume_root(goal_id: str) -> Path | None:
    return resolve_volume_root(goal_id)


def _volume_chapter_ids(root: Path) -> list[str]:
    return sorted(
        path.stem
        for path in (root / "chapters").glob("*.md")
        if path.name != "VOLUME-CONSOLIDATED.md"
    )


def _lab_on_disk(section_dir: Path, lab_path: str) -> bool:
    if lab_path == "lab/":
        lab = section_dir / "lab"
        return lab.is_dir() and any(path.is_file() for path in lab.rglob("*"))
    archive = section_dir / "lab.zip"
    return archive.is_file() and archive.stat().st_size > 0


@pytest.mark.parametrize("goal_id", _GOALS)
def test_each_goal_covers_its_volume_and_every_section_is_ready(goal_id: str) -> None:
    goal = fundamentals_content_dir() / goal_id
    manifest = FundamentalsManifest.model_validate_json(
        (goal / "manifest.json").read_text(encoding="utf-8")
    )

    assert manifest.goal_id == goal_id
    assert manifest.canonical_source == "chapters"
    assert len(manifest.sections) == _EXPECTED_CHAPTER_COUNT
    assert [section.order for section in manifest.sections] == list(
        range(1, _EXPECTED_CHAPTER_COUNT + 1)
    )

    published_ids = [section.id for section in manifest.sections]
    assert len(published_ids) == len(set(published_ids))
    assert "VOLUME-CONSOLIDATED" not in published_ids

    volume = _volume_root(goal_id)
    module_ids: set[str] | None = None
    if volume is not None:
        expected_ids = _volume_chapter_ids(volume)
        assert len(expected_ids) == _EXPECTED_CHAPTER_COUNT
        assert set(published_ids) == set(expected_ids)
        modules = json.loads((volume / "manifest.json").read_text(encoding="utf-8"))["modules"]
        module_ids = {module["id"] for module in modules}
    else:
        pattern = _CHAPTER_ID[goal_id]
        assert all(pattern.fullmatch(section_id) for section_id in published_ids)

    section_dirs = {path.name for path in (goal / "sections").iterdir() if path.is_dir()}
    assert section_dirs == set(published_ids)

    for section in manifest.sections:
        section_dir = goal / "sections" / section.id
        report = assess_section(section_dir)
        assert report.ready is True
        assert report.missing == []

        meta = FundamentalsSectionMeta.model_validate_json(
            (section_dir / "meta.json").read_text(encoding="utf-8")
        )
        assert meta.source_chapter == f"chapters/{section.id}.md"
        assert "VOLUME-CONSOLIDATED" not in meta.source_chapter
        assert meta.checkpoint_id == section.checkpoint_id == section.module
        assert (section_dir / "chapter.md").read_text(encoding="utf-8").strip()
        assert (section_dir / "study-guide.md").read_text(encoding="utf-8").strip()
        assert meta.study_guide_path == "study-guide.md"
        assert _lab_on_disk(section_dir, meta.lab_path)

        if module_ids is not None:
            assert section.checkpoint_id in module_ids

        if volume is None:
            continue
        chapter_source = volume / "chapters" / f"{section.id}.md"
        assert (section_dir / "chapter.md").read_bytes() == chapter_source.read_bytes()
        guide_source = volume / "study-guides" / f"{section.id}.md"
        if guide_source.is_file():
            assert (section_dir / "study-guide.md").read_bytes() == guide_source.read_bytes()


def test_canonical_chapter_sources_are_unique_across_goals() -> None:
    sources: list[str] = []
    ids: list[str] = []
    for goal_id in _GOALS:
        goal = fundamentals_content_dir() / goal_id
        manifest = FundamentalsManifest.model_validate_json(
            (goal / "manifest.json").read_text(encoding="utf-8")
        )
        assert manifest.canonical_source == "chapters"
        for section in manifest.sections:
            ids.append(section.id)
            meta = FundamentalsSectionMeta.model_validate_json(
                (goal / "sections" / section.id / "meta.json").read_text(encoding="utf-8")
            )
            sources.append(meta.source_chapter)

    assert len(sources) == len(set(sources)) == _EXPECTED_CHAPTER_COUNT * len(_GOALS)
    assert len(ids) == len(set(ids))
    assert all(source.startswith("chapters/") and source.endswith(".md") for source in sources)
    assert all("VOLUME-CONSOLIDATED" not in source for source in sources)
