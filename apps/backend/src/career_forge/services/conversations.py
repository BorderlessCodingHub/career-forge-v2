"""Conversations with Tutor and Mentor, kept per learner, Roadmap and Node.

The server is the only memory. What the browser claims was said is not used.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.study import ConversationMessage
from career_forge.schemas.assistant import Assistant, ChatMessage, Conversation
from career_forge.services.open_assessments import paused_by
from career_forge.services.roadmap import LearnerRoadmap

_REMEMBERED = 6
_SHOWN = 200


def _messages(
    session: Session, on: LearnerRoadmap, assistant: Assistant, node_id: str | None, limit: int,
) -> list[ChatMessage]:
    newest = session.scalars(
        select(ConversationMessage)
        .where(
            *on.owns(ConversationMessage),
            ConversationMessage.assistant == assistant,
            # Renders IS NULL for the Mentor, who speaks about the whole Roadmap.
            ConversationMessage.skill_node_id == node_id,
        )
        .order_by(ConversationMessage.id.desc())
        .limit(limit),
    ).all()
    return [ChatMessage(role=row.role, content=row.content) for row in reversed(newest)]


def recent_messages(
    session: Session, on: LearnerRoadmap, assistant: Assistant, node_id: str | None = None,
) -> list[ChatMessage]:
    """What the assistant remembers when it answers."""
    return _messages(session, on, assistant, node_id, _REMEMBERED)


def read_conversation(
    session: Session, on: LearnerRoadmap, assistant: Assistant, node_id: str | None = None,
) -> Conversation:
    """What was said. While an official attempt is open, only why it is paused."""
    paused = paused_by(session, on)
    shown = [] if paused else _messages(session, on, assistant, node_id, _SHOWN)
    return Conversation(messages=shown, paused_by=paused)


def record_exchange(
    session: Session,
    on: LearnerRoadmap,
    assistant: Assistant,
    node_id: str | None,
    *,
    question: str,
    reply: str,
) -> None:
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
    session.commit()
