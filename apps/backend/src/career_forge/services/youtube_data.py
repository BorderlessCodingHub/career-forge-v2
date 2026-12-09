"""YouTube Data API search for one Video Reference. Not a Forge search tool."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any
from urllib import error, parse, request

from career_forge.services.video_references import passes_video_reference_bar

YOUTUBE_API = "https://www.googleapis.com/youtube/v3"
_SEARCH_PART = "snippet"
_VIDEO_PART = "snippet,contentDetails,status"


def _youtube_get(
    url: str,
    timeout: float,
    opener: Callable[..., Any] | None = None,
) -> dict[str, Any]:
    open_url = opener or request.urlopen
    req = request.Request(url, method="GET")
    try:
        with open_url(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except error.HTTPError as exc:
        raise OSError(f"youtube HTTP {exc.code}") from None
    except error.URLError:
        raise OSError("youtube request failed") from None


class YoutubeDataClient:
    """One search plus one videos lookup. The first hit that passes the bar wins."""

    def __init__(
        self,
        api_key: str,
        *,
        get: Callable[[str], dict[str, Any]] | None = None,
        timeout: float = 8.0,
    ) -> None:
        self._api_key = api_key
        self._timeout = timeout
        self._get = get or (lambda url: _youtube_get(url, timeout))

    def find(self, query: str) -> dict[str, Any] | None:
        text = query.strip()
        if not text:
            return None
        search = self._get(self._url("search", self._search_params(text)))
        ids = _video_ids(search)
        if not ids:
            return None
        details = self._get(self._url("videos", {"part": _VIDEO_PART, "id": ",".join(ids)}))
        by_id = {
            item.get("id"): item
            for item in details.get("items") or []
            if isinstance(item, dict)
        }
        for video_id in ids:
            video = by_id.get(video_id)
            if isinstance(video, dict) and passes_video_reference_bar(video):
                return video
        return None

    def _search_params(self, query: str) -> dict[str, str]:
        return {
            "part": _SEARCH_PART,
            "type": "video",
            "videoEmbeddable": "true",
            "videoDuration": "medium",
            "relevanceLanguage": "en",
            "maxResults": "5",
            "q": query,
        }

    def _url(self, method: str, params: dict[str, str]) -> str:
        query = parse.urlencode({**params, "key": self._api_key})
        return f"{YOUTUBE_API}/{method}?{query}"


def _video_ids(payload: dict[str, Any]) -> list[str]:
    ids: list[str] = []
    for item in payload.get("items") or []:
        if not isinstance(item, dict):
            continue
        raw = item.get("id")
        video_id = raw.get("videoId") if isinstance(raw, dict) else None
        if isinstance(video_id, str) and video_id and video_id not in ids:
            ids.append(video_id)
    return ids
