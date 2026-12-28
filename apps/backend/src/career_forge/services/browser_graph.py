"""The Roadmap a browser holds before the learner has a forge."""

from __future__ import annotations

from sqlalchemy.orm import Session

from career_forge.schemas.common import UserSkillNode
from career_forge.schemas.roadmap import RoadmapResponse
from career_forge.services.roadmap import get_user_roadmap, sync_user_graph
from career_forge.services.roadmap.progression import without_mastery
from career_forge.services.video_references import merge_stored_video_references


def keep_browser_graph(
    session: Session, external_id: str, nodes: list[UserSkillNode],
) -> RoadmapResponse:
    """Save it, without the mastery it claims.

    A forge saves its own Roadmap on the server. Writing over it from here could
    change the criteria of an assessment, or put one Roadmap's Tasks on another.
    """
    current = get_user_roadmap(session, external_id)
    if current.roadmap_id is not None:
        return current
    kept = merge_stored_video_references(session, external_id, without_mastery(nodes))
    return sync_user_graph(session, external_id, kept)
