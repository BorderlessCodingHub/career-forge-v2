"""LABS01-90 — one Video Reference per Node after the Roadmap exists."""

from __future__ import annotations

import io
from email.message import Message
from typing import Any
from urllib import error
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

from career_forge.config import settings
from career_forge.schemas.common import Priority, SkillStatus, UserSkillNode
from career_forge.services.forge_persistence import persist_graph_ready
from career_forge.services.video_references import (
    attach_video_references,
    passes_video_reference_bar,
    run_video_reference_pass,
)
from career_forge.services.youtube_data import YoutubeDataClient, _youtube_get

DOCS = "https://fastapi.tiangolo.com/"
WATCH = "https://www.youtube.com/watch?v=abcdefghijk"
VIDEO_ID = "abcdefghijk"


def _video(
    *,
    duration: str = "PT12M",
    language: str = "en",
    embeddable: bool = True,
    views: str | None = None,
    channel: str = "UC-any-channel",
    video_id: str = VIDEO_ID,
    title: str = "Retrieval in practice",
) -> dict[str, Any]:
    item: dict[str, Any] = {
        "id": video_id,
        "snippet": {
            "title": title,
            "channelId": channel,
            "defaultAudioLanguage": language,
        },
        "contentDetails": {"duration": duration},
        "status": {"embeddable": embeddable},
    }
    if views is not None:
        item["statistics"] = {"viewCount": views}
    return item


def _node(
    node_id: str = "rag-retrieval",
    title: str = "Retrieval",
    url: str = DOCS,
) -> UserSkillNode:
    return UserSkillNode(
        node_id=node_id,
        title=title,
        status=SkillStatus.RECOMENDADO,
        mastery_score=0,
        priority=Priority.HIGH,
        rationale="Start with the documents.",
        tasks=[
            {
                "title": "Read the docs",
                "outcome": "Explain the idea.",
                "evidence_prompt": "A short note.",
            },
        ],
        references=[
            {
                "title": "FastAPI",
                "url": url,
                "snippet": "Official docs",
                "source_type": "official_docs",
            },
        ],
    )


def _urls(client: TestClient, user_id: str) -> dict[str, list[str]]:
    response = client.get("/roadmap/current", params={"user_id": user_id})
    assert response.status_code == 200
    return {
        node["node_id"]: [item["url"] for item in node["references"]]
        for node in response.json()["nodes"]
    }


def test_quality_bar_accepts_four_to_twenty_minutes_of_english_embeddable_video() -> None:
    assert passes_video_reference_bar(_video(duration="PT4M"))
    assert passes_video_reference_bar(_video(duration="PT4M0S"))
    assert passes_video_reference_bar(_video(duration="PT15M30S"))
    assert passes_video_reference_bar(_video(duration="PT20M"))
    assert passes_video_reference_bar(_video(language="en-GB"))
    assert passes_video_reference_bar(_video(language="en_US"))
    assert passes_video_reference_bar(_video(views="0", channel="UC-small"))
    assert passes_video_reference_bar(_video(views="9000000", channel="UC-large"))


def test_quality_bar_rejects_short_long_non_english_and_non_embeddable() -> None:
    assert not passes_video_reference_bar(_video(duration="PT3M59S"))
    assert not passes_video_reference_bar(_video(duration="PT20M1S"))
    assert not passes_video_reference_bar(_video(duration="PT1H"))
    assert not passes_video_reference_bar(_video(language="pt-BR"))
    assert not passes_video_reference_bar(_video(language=""))
    assert not passes_video_reference_bar(_video(embeddable=False))
    missing_status = _video()
    del missing_status["status"]
    assert not passes_video_reference_bar(missing_status)


def test_attach_appends_one_video_after_official_docs_and_skips_a_second() -> None:
    calls: list[str] = []

    def find(query: str) -> dict[str, Any]:
        calls.append(query)
        return _video(title="Retrieval")

    nodes = [
        _node(),
        _node(node_id="rag-generation", title="Generation", url="https://docs.python.org/3/"),
    ]
    once = attach_video_references(nodes, find)
    assert calls == ["Retrieval", "Generation"]
    assert [item["url"] for item in once[0].references] == [DOCS, WATCH]
    assert once[0].references[0]["source_type"] == "official_docs"
    assert once[0].references[1]["source_type"] == "video"
    assert once[0].references[0]["title"] == "FastAPI"
    assert once[0].references[1]["title"] == "Retrieval"

    def explode(query: str) -> dict[str, Any]:
        raise AssertionError(query)

    twice = attach_video_references(once, explode)
    assert [item["url"] for item in twice[0].references] == [DOCS, WATCH]


def test_attach_drops_a_video_outside_the_bar() -> None:
    updated = attach_video_references([_node()], lambda _query: _video(duration="PT2M"))
    assert [item["url"] for item in updated[0].references] == [DOCS]


def test_youtube_search_asks_for_medium_english_embeddable_videos_without_a_view_floor() -> None:
    calls: list[str] = []

    def get(url: str) -> dict[str, Any]:
        calls.append(url)
        path = urlsplit(url).path
        if path.endswith("/search"):
            return {
                "items": [
                    {"id": {"videoId": "aaaaaaaaaaa"}},
                    {"id": {"videoId": "bbbbbbbbbbb"}},
                ],
            }
        return {
            "items": [
                _video(video_id="aaaaaaaaaaa", duration="PT2M"),
                _video(video_id="bbbbbbbbbbb", duration="PT10M", views="1", title="Keep"),
            ],
        }

    chosen = YoutubeDataClient("secret-key", get=get).find("Retrieval")
    assert chosen is not None
    assert chosen["id"] == "bbbbbbbbbbb"

    search = parse_qs(urlsplit(calls[0]).query)
    assert search["type"] == ["video"]
    assert search["videoDuration"] == ["medium"]
    assert search["videoEmbeddable"] == ["true"]
    assert search["relevanceLanguage"] == ["en"]
    assert search["q"] == ["Retrieval"]
    assert "channelId" not in search
    assert "order" not in search

    videos = parse_qs(urlsplit(calls[1]).query)
    assert videos["part"] == ["snippet,contentDetails,status"]
    assert "statistics" not in videos["part"][0]
    assert videos["id"] == ["aaaaaaaaaaa,bbbbbbbbbbb"]
    assert videos["key"] == ["secret-key"]


def test_youtube_http_error_hides_the_request_url() -> None:
    def boom(*_args: object, **_kwargs: object) -> None:
        raise error.HTTPError(
            "https://www.googleapis.com/youtube/v3/search?key=secret-key",
            403,
            "Forbidden",
            Message(),
            io.BytesIO(b"{}"),
        )

    with pytest.raises(OSError, match="youtube HTTP 403") as caught:
        _youtube_get(
            "https://www.googleapis.com/youtube/v3/search?key=secret-key",
            1,
            opener=boom,
        )
    assert "secret-key" not in str(caught.value)


def test_pass_attaches_the_video_and_a_later_sync_keeps_it(client: TestClient) -> None:
    user_id = "video-ref-sync"
    nodes = [_node()]
    persist_graph_ready(
        user_id,
        {"type": "graph_ready", "graph": [node.model_dump(mode="json") for node in nodes]},
        graph_run_id="run-video-ref-sync",
        goal_id="rag-engineer",
    )
    calls: list[str] = []

    def find(query: str) -> dict[str, Any]:
        calls.append(query)
        return _video()

    run_video_reference_pass(user_id, "run-video-ref-sync", find=find)
    assert calls == ["Retrieval"]
    assert _urls(client, user_id)["rag-retrieval"] == [DOCS, WATCH]

    synced = client.post(
        "/roadmap/sync",
        json={"user_id": user_id, "nodes": [node.model_dump(mode="json") for node in nodes]},
    )
    assert synced.status_code == 200
    assert _urls(client, user_id)["rag-retrieval"] == [DOCS, WATCH]

    run_video_reference_pass(user_id, "run-video-ref-sync", find=find)
    assert calls == ["Retrieval"]


def test_failed_pass_leaves_documents_and_does_not_retry(client: TestClient) -> None:
    user_id = "video-ref-fail"
    nodes = [
        _node(),
        _node(node_id="rag-generation", title="Generation", url="https://docs.python.org/3/"),
    ]
    persist_graph_ready(
        user_id,
        {"type": "graph_ready", "graph": [node.model_dump(mode="json") for node in nodes]},
        graph_run_id="run-video-ref-fail",
        goal_id="rag-engineer",
    )
    calls = {"n": 0}

    def find(query: str) -> dict[str, Any]:
        calls["n"] += 1
        if query == "Generation":
            raise OSError("youtube HTTP 500")
        return _video()

    run_video_reference_pass(user_id, "run-video-ref-fail", find=find)
    urls = _urls(client, user_id)
    assert urls["rag-retrieval"] == [DOCS]
    assert urls["rag-generation"] == ["https://docs.python.org/3/"]
    assert calls["n"] == 2

    def explode(_query: str) -> dict[str, Any]:
        raise AssertionError("retried")

    run_video_reference_pass(user_id, "run-video-ref-fail", find=explode)
    assert _urls(client, user_id)["rag-retrieval"] == [DOCS]


def test_missing_key_leaves_documents_and_does_not_retry(client: TestClient) -> None:
    user_id = "video-ref-nokey"
    settings.youtube_api_key = ""
    persist_graph_ready(
        user_id,
        {"type": "graph_ready", "graph": [_node().model_dump(mode="json")]},
        graph_run_id="run-video-ref-nokey",
        goal_id="rag-engineer",
    )
    run_video_reference_pass(user_id, "run-video-ref-nokey")
    assert _urls(client, user_id)["rag-retrieval"] == [DOCS]

    def explode(_query: str) -> dict[str, Any]:
        raise AssertionError("retried")

    run_video_reference_pass(user_id, "run-video-ref-nokey", find=explode)
    assert _urls(client, user_id)["rag-retrieval"] == [DOCS]


def test_a_later_forge_does_not_keep_the_previous_video(client: TestClient) -> None:
    user_id = "video-ref-next-forge"
    persist_graph_ready(
        user_id,
        {"type": "graph_ready", "graph": [_node().model_dump(mode="json")]},
        graph_run_id="run-video-ref-first",
        goal_id="rag-engineer",
    )
    run_video_reference_pass(user_id, "run-video-ref-first", find=lambda _query: _video())
    assert WATCH in _urls(client, user_id)["rag-retrieval"]

    replacement = "https://docs.python.org/3/tutorial/"
    persist_graph_ready(
        user_id,
        {
            "type": "graph_ready",
            "graph": [_node(url=replacement).model_dump(mode="json")],
        },
        graph_run_id="run-video-ref-second",
        goal_id="rag-engineer",
    )
    urls = _urls(client, user_id)["rag-retrieval"]
    assert urls == [replacement]
    assert WATCH not in urls


def test_replayed_graph_ready_keeps_the_attached_video(client: TestClient) -> None:
    user_id = "video-ref-replay"
    payload = [_node().model_dump(mode="json")]
    persist_graph_ready(
        user_id,
        {"type": "graph_ready", "graph": payload},
        graph_run_id="run-video-ref-replay",
        goal_id="rag-engineer",
    )
    run_video_reference_pass(user_id, "run-video-ref-replay", find=lambda _query: _video())
    persist_graph_ready(
        user_id,
        {"type": "graph_ready", "graph": payload},
        graph_run_id="run-video-ref-replay",
        goal_id="rag-engineer",
    )
    assert _urls(client, user_id)["rag-retrieval"] == [DOCS, WATCH]
