"""Attach one Video Reference per Node after the Roadmap exists.

The pass is not a Live Forge timeline step. A failed pass leaves the Nodes
with their documents and is not run again for that forge.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Callable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.config import settings
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.repositories.user import get_by_external_id
from career_forge.db.session import SessionLocal
from career_forge.schemas.common import UserSkillNode
from career_forge.services.roadmap import sync_user_graph
from career_forge.services.roadmap.evidence import read_evidence
from career_forge.services.roadmap.repository import _user_state_map, find_artifact

logger = logging.getLogger(__name__)
_TASKS: set[asyncio.Task[None]] = set()

VIDEO_SOURCE = "video"
MIN_SECONDS = 4 * 60
MAX_SECONDS = 20 * 60
_VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_DURATION = re.compile(r"^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$")

Finder = Callable[[str], dict[str, Any] | None]


def duration_seconds(value: str) -> int | None:
    match = _DURATION.fullmatch(value or "")
    if match is None or not any(match.groups()):
        return None
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return hours * 3600 + minutes * 60 + seconds


def _is_english(value: object) -> bool:
    if not isinstance(value, str):
        return False
    lang = value.strip().lower().replace("_", "-")
    return lang == "en" or lang.startswith("en-")


def passes_video_reference_bar(video: dict[str, Any]) -> bool:
    """4–20 minutes, English, embeddable. Any channel. No view floor."""
    video_id = video.get("id")
    if not isinstance(video_id, str) or _VIDEO_ID.fullmatch(video_id) is None:
        return False
    snippet = video.get("snippet") if isinstance(video.get("snippet"), dict) else {}
    title = str(snippet.get("title") or "").strip()
    if not title:
        return False
    content = video.get("contentDetails") if isinstance(video.get("contentDetails"), dict) else {}
    seconds = duration_seconds(str(content.get("duration") or ""))
    if seconds is None or seconds < MIN_SECONDS or seconds > MAX_SECONDS:
        return False
    status = video.get("status") if isinstance(video.get("status"), dict) else {}
    if status.get("embeddable") is not True:
        return False
    language = snippet.get("defaultAudioLanguage") or snippet.get("defaultLanguage")
    return _is_english(language)


def watch_url(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={video_id}"


def reference_from_video(video: dict[str, Any]) -> dict[str, str] | None:
    if not passes_video_reference_bar(video):
        return None
    snippet = video["snippet"]
    return {
        "title": str(snippet["title"]).strip(),
        "url": watch_url(str(video["id"])),
        "snippet": "",
        "source_type": VIDEO_SOURCE,
    }


def _has_video(references: list[dict[str, str]]) -> bool:
    return any(item.get("source_type") == VIDEO_SOURCE for item in references)


def attach_video_references(
    nodes: list[UserSkillNode],
    find: Finder,
) -> list[UserSkillNode]:
    """Append at most one video after the documents already on each Node."""
    updated: list[UserSkillNode] = []
    for node in nodes:
        if _has_video(node.references):
            updated.append(node)
            continue
        query = (node.title or node.node_id).strip()
        if not query:
            updated.append(node)
            continue
        reference = reference_from_video(find(query) or {})
        if reference is None or any(item.get("url") == reference["url"] for item in node.references):
            updated.append(node)
            continue
        updated.append(
            node.model_copy(update={"references": [*node.references, reference]}),
        )
    return updated


def _stored_video(item: dict[str, Any]) -> dict[str, str] | None:
    if item.get("type") != "reference" or str(item.get("source_type") or "") != VIDEO_SOURCE:
        return None
    url = str(item.get("url") or "")
    title = str(item.get("title") or "").strip()
    if not title or not url.startswith(("http://", "https://")):
        return None
    reference = {
        "title": title,
        "url": url,
        "snippet": str(item.get("snippet") or ""),
        "source_type": VIDEO_SOURCE,
    }
    if item.get("id"):
        reference["id"] = str(item["id"])
    return reference


def merge_stored_video_references(
    session: Session,
    external_user_id: str,
    nodes: list[UserSkillNode],
    *,
    artifact: ForgeArtifact | None = None,
) -> list[UserSkillNode]:
    """Keep a video already stored when a later write sends the pre-video graph."""
    user = get_by_external_id(session, external_user_id)
    if user is None:
        return nodes
    rows = _user_state_map(session, user, artifact or find_artifact(session, user))
    merged: list[UserSkillNode] = []
    for node in nodes:
        row = rows.get(node.node_id)
        if row is None or _has_video(node.references):
            merged.append(node)
            continue
        stored = [
            video
            for item in read_evidence(row.evidence).checklist
            if (video := _stored_video(item)) is not None
        ]
        urls = {item.get("url") for item in node.references}
        extra = next((video for video in stored if video["url"] not in urls), None)
        if extra is None:
            merged.append(node)
            continue
        merged.append(node.model_copy(update={"references": [*node.references, extra]}))
    return merged


def _claim_snapshot(graph_run_id: str) -> list[Any] | None:
    """Mark the pass started. None means there is nothing to do."""
    with SessionLocal() as session:
        artifact = session.scalar(
            select(ForgeArtifact)
            .where(ForgeArtifact.graph_run_id == graph_run_id)
            .with_for_update(),
        )
        if artifact is None or artifact.video_reference_attempted:
            return None
        snapshot = list(artifact.snapshot or [])
        artifact.video_reference_attempted = True
        session.commit()
        return snapshot


def _store(user_id: str, graph_run_id: str, nodes: list[UserSkillNode]) -> None:
    with SessionLocal() as session:
        artifact = session.scalar(
            select(ForgeArtifact).where(ForgeArtifact.graph_run_id == graph_run_id),
        )
        # The learner may have opened another Roadmap while the search ran.
        sync_user_graph(session, user_id, nodes, commit=False, artifact=artifact)
        if artifact is not None:
            artifact.snapshot = [node.model_dump(mode="json") for node in nodes]
        session.commit()


def _finder_from_settings() -> Finder | None:
    key = settings.youtube_api_key.strip()
    if not key:
        return None
    from career_forge.services.youtube_data import YoutubeDataClient

    return YoutubeDataClient(key).find


def _gained_video(before: list[UserSkillNode], after: list[UserSkillNode]) -> bool:
    return any(
        not _has_video(old.references) and _has_video(new.references)
        for old, new in zip(before, after, strict=True)
    )


def run_video_reference_pass(
    user_id: str,
    graph_run_id: str,
    *,
    find: Finder | None = None,
) -> None:
    """One pass for this forge. Failure leaves documents and does not retry."""
    snapshot = _claim_snapshot(graph_run_id)
    if snapshot is None:
        return
    nodes = [
        UserSkillNode.model_validate(raw)
        for raw in snapshot
        if isinstance(raw, dict) and raw.get("node_id")
    ]
    if not nodes:
        return
    finder = find if find is not None else _finder_from_settings()
    if finder is None:
        return
    try:
        updated = attach_video_references(nodes, finder)
    except Exception as exc:
        logger.warning(
            "Video reference pass failed for forge %s (%s)",
            graph_run_id,
            type(exc).__name__,
        )
        return
    if not _gained_video(nodes, updated):
        return
    _store(user_id, graph_run_id, updated)


def schedule_video_reference_pass(user_id: str, graph_run_id: str) -> None:
    """Run the pass after graph_ready has been saved, off the timeline."""

    async def _run() -> None:
        try:
            await asyncio.to_thread(run_video_reference_pass, user_id, graph_run_id)
        except Exception:
            logger.warning("Video reference pass crashed for forge %s", graph_run_id)

    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        run_video_reference_pass(user_id, graph_run_id)
        return
    task = loop.create_task(_run())
    _TASKS.add(task)
    task.add_done_callback(_TASKS.discard)
