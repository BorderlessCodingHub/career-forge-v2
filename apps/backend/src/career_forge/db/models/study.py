"""What a learner keeps while studying one Node of one Roadmap (LABS01-251)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, declared_attr, mapped_column

from career_forge.db.base import Base


class _OnRoadmap:
    """Owned by a learner and one Roadmap. No Roadmap when she has no forge."""

    @declared_attr
    def user_id(cls) -> Mapped[uuid.UUID]:
        return mapped_column(
            UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False,
        )

    @declared_attr
    def artifact_id(cls) -> Mapped[int | None]:
        return mapped_column(
            BigInteger, ForeignKey("forge_artifacts.id", ondelete="CASCADE"), index=True,
        )


def _owner_index(table: str) -> Index:
    return Index(f"ix_{table}_owner", "user_id", "artifact_id")


def _one_per(name: str, *columns: str) -> UniqueConstraint:
    return UniqueConstraint(
        "user_id", "artifact_id", *columns, name=name, postgresql_nulls_not_distinct=True,
    )


class StudyPosition(_OnRoadmap, Base):
    """Where she stopped on a Node. The newest one is where she resumes."""

    __tablename__ = "study_positions"
    __table_args__ = (
        _one_per("uq_study_position", "skill_node_id"),
        _owner_index("study_positions"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    skill_node_id: Mapped[str] = mapped_column(String(64), nullable=False)
    section: Mapped[str] = mapped_column(String(16), nullable=False)
    reference_id: Mapped[str | None] = mapped_column(String(255))
    focus: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False,
    )


class StudyEvidence(_OnRoadmap, Base):
    """Her own record of what she built. Private until she picks it."""

    __tablename__ = "study_evidence"
    __table_args__ = (_owner_index("study_evidence"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    skill_node_id: Mapped[str] = mapped_column(String(64), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False, server_default="")
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False,
    )


class ConversationMessage(_OnRoadmap, Base):
    """One turn with the Tutor (about a Node) or the Mentor (no Node)."""

    __tablename__ = "conversation_messages"
    __table_args__ = (_owner_index("conversation_messages"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    assistant: Mapped[str] = mapped_column(String(16), nullable=False)
    skill_node_id: Mapped[str | None] = mapped_column(String(64))
    # The run an old exchange came from. Hers to read, never the memory of an assistant.
    archived_run_id: Mapped[str | None] = mapped_column(String(64))
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False,
    )


class OpenAssessment(_OnRoadmap, Base):
    """An official attempt whose questions she has seen and not handed in."""

    __tablename__ = "open_assessments"
    __table_args__ = (
        _one_per("uq_open_assessment", "skill_node_id", "modality"),
        _owner_index("open_assessments"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    skill_node_id: Mapped[str] = mapped_column(String(64), nullable=False)
    modality: Mapped[str] = mapped_column(String(16), nullable=False)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class DismissedSuggestion(_OnRoadmap, Base):
    """A Mentor suggestion she ignored. A new attempt has a new key."""

    __tablename__ = "dismissed_suggestions"
    __table_args__ = (
        _one_per("uq_dismissed_suggestion", "key"),
        _owner_index("dismissed_suggestions"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    key: Mapped[str] = mapped_column(String(160), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False,
    )
