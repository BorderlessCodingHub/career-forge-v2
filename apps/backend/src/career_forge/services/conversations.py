"""Conversations with Tutor and Mentor, kept per learner, Roadmap and Node.

The server is the only memory. What the browser claims was said is not used, and
nothing else is learned from a conversation, so deleting it is forgetting it.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.skill_node import SkillNode
from career_forge.db.models.study import ConversationMessage
from career_forge.db.models.user import User
from career_forge.db.repositories.user import get_by_external_id
from career_forge.errors import ConflictError, NotFoundError
from career_forge.schemas.assistant import (
    Assistant,
    ChatMessage,
    Conversation,
    ConversationSummary,
    Memory,
)
from career_forge.services.open_assessments import paused_by, require_assistance
from career_forge.services.roadmap import LearnerRoadmap, learner_roadmap

_REMEMBERED = 6
_SHOWN = 200
_NONE = "-"


def _newest(
    session: Session, on: LearnerRoadmap, assistant: Assistant, node_id: str | None, limit: int,
) -> list[ConversationMessage]:
    """The last messages, in the order they were said."""
    newest = session.scalars(
        select(ConversationMessage)
        .where(
            *on.owns(ConversationMessage),
            # An old exchange has no reliable Roadmap, so no assistant remembers it.
            ConversationMessage.archived_run_id.is_(None),
            ConversationMessage.assistant == assistant,
            # Renders IS NULL for the Mentor, who speaks about the whole Roadmap.
            ConversationMessage.skill_node_id == node_id,
        )
        .order_by(ConversationMessage.id.desc())
        .limit(limit),
    ).all()
    return list(reversed(newest))


def _said(rows: list[ConversationMessage]) -> list[ChatMessage]:
    return [ChatMessage(role=row.role, content=row.content) for row in rows]


def recall(
    session: Session, on: LearnerRoadmap, assistant: Assistant, node_id: str | None = None,
) -> Memory:
    """What the assistant remembers when it answers."""
    rows = _newest(session, on, assistant, node_id, _REMEMBERED)
    return Memory(messages=_said(rows), last_id=rows[-1].id if rows else None)


def read_conversation(
    session: Session, on: LearnerRoadmap, assistant: Assistant, node_id: str | None = None,
) -> Conversation:
    """What was said. While an official attempt is open, only why it is paused."""
    paused = paused_by(session, on)
    rows = [] if paused else _newest(session, on, assistant, node_id, _SHOWN)
    public_id = on.artifact.public_id if on.artifact else None
    return Conversation(
        id=_public_id(assistant, public_id, node_id) if rows else None,
        messages=_said(rows),
        paused_by=paused,
    )


def record_exchange(
    session: Session,
    on: LearnerRoadmap,
    assistant: Assistant,
    node_id: str | None,
    *,
    question: str,
    reply: str,
    memory: Memory,
) -> str:
    """Keep both turns, unless she deleted what the reply was written from.

    Returns the id to delete the conversation by.
    """
    get_by_external_id(session, on.user.external_id, lock=True)
    if memory.last_id is not None and not session.scalar(
        select(ConversationMessage.id).where(ConversationMessage.id == memory.last_id),
    ):
        session.rollback()
        raise ConflictError("This conversation was deleted while the reply was being written")
    for role, content in (("user", question), ("assistant", reply)):
        session.add(
            ConversationMessage(
                user_id=on.user.id,
                artifact_id=on.id,
                assistant=assistant,
                skill_node_id=node_id,
                role=role,
                content=content,
            ),
        )
        # One by one, so the reply always gets the later id.
        session.flush()
    conversation_id = _public_id(assistant, on.artifact.public_id if on.artifact else None, node_id)
    session.commit()
    return conversation_id


def _public_id(
    assistant: str, roadmap_id: Any, node_id: str | None, archived_run_id: str | None = None,
) -> str:
    if archived_run_id:
        return f"{assistant}.archive.{archived_run_id}"
    return f"{assistant}.{roadmap_id or _NONE}.{node_id or _NONE}"


_WHICH = (
    ConversationMessage.assistant, ConversationMessage.artifact_id,
    ConversationMessage.skill_node_id, ConversationMessage.archived_run_id,
)


def list_conversations(session: Session, user: User) -> list[ConversationSummary]:
    """Every conversation, with the ones from before her first Roadmap. Newest first."""
    artifacts = {
        row.id: row
        for row in session.scalars(select(ForgeArtifact).where(ForgeArtifact.user_id == user.id))
    }
    last_at = func.max(ConversationMessage.created_at)
    groups = session.execute(
        select(*_WHICH, func.count(), last_at)
        .where(ConversationMessage.user_id == user.id)
        .group_by(*_WHICH)
        .order_by(last_at.desc()),
    ).all()
    found: list[ConversationSummary] = []
    for assistant, artifact_id, node_id, archived_run_id, count, at in groups:
        artifact = artifacts.get(artifact_id)
        roadmap_id = artifact.public_id if artifact else None
        found.append(
            ConversationSummary(
                id=_public_id(assistant, roadmap_id, node_id, archived_run_id),
                assistant=assistant,
                archived=archived_run_id is not None,
                roadmap_id=roadmap_id,
                roadmap_title=artifact.title if artifact else None,
                node_id=node_id,
                node_title=_node_title(session, artifact, node_id),
                messages=count,
                last_at=at,
            ),
        )
    return found


def _node_title(
    session: Session, artifact: ForgeArtifact | None, node_id: str | None,
) -> str | None:
    if node_id is None:
        return None
    for node in artifact.snapshot if artifact else []:
        if node.get("node_id") == node_id and node.get("title"):
            return node["title"]
    row = session.get(SkillNode, node_id)
    return row.title if row else node_id


def messages_by_conversation(session: Session, user: User) -> dict[str, list[ConversationMessage]]:
    """Everything that was said, by conversation id."""
    public = {
        row.id: row.public_id
        for row in session.scalars(select(ForgeArtifact).where(ForgeArtifact.user_id == user.id))
    }
    said: dict[str, list[ConversationMessage]] = defaultdict(list)
    for row in session.scalars(
        select(ConversationMessage)
        .where(ConversationMessage.user_id == user.id)
        .order_by(ConversationMessage.id),
    ):
        key = _public_id(
            row.assistant, public.get(row.artifact_id), row.skill_node_id, row.archived_run_id,
        )
        said[key].append(row)
    return said


def read_saved(session: Session, external_id: str, conversation_id: str) -> Conversation:
    """One conversation of her history. Refused during an official attempt, like the rest."""
    on = learner_roadmap(session, external_id)
    require_assistance(session, on)
    rows = messages_by_conversation(session, on.user).get(conversation_id)
    if rows is None:
        raise NotFoundError("Conversation not found")
    return Conversation(id=conversation_id, messages=_said(rows))


def delete_conversations(
    session: Session, external_id: str, conversation_id: str | None = None,
) -> None:
    """One conversation, or all. Notes, evidence and official results stay."""
    # Held until commit, so a reply being written cannot bring it back.
    user = get_by_external_id(session, external_id, lock=True)
    said = messages_by_conversation(session, user) if user else {}
    if conversation_id is not None and conversation_id not in said:
        session.rollback()
        raise NotFoundError("Conversation not found")
    chosen = said.values() if conversation_id is None else [said[conversation_id]]
    ids = [row.id for rows in chosen for row in rows]
    session.execute(delete(ConversationMessage).where(ConversationMessage.id.in_(ids)))
    session.commit()
