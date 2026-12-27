import uuid
from datetime import datetime, time

from sqlalchemy import Boolean, DateTime, Index, SmallInteger, String, Text, Time, func, text
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from career_forge.db.base import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        Index(
            "uq_users_borderless_user_id",
            "borderless_user_id",
            unique=True,
            postgresql_where=text("borderless_user_id IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    external_id: Mapped[str | None] = mapped_column(
        String(64), unique=True, nullable=True, index=True
    )
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(16), nullable=True)
    password_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    email_confirmed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    borderless_user_id: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    borderless_access_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    borderless_refresh_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    borderless_access_unrenewable: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    membership_read_failed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    membership_label: Mapped[str] = mapped_column(
        String(16), nullable=False, default="external", server_default="external"
    )
    membership_entitled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    operator_membership_label: Mapped[str | None] = mapped_column(
        String(16), nullable=True
    )
    billing_entitled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    stripe_customer_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    stripe_subscription_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    stripe_subscription_status: Mapped[str | None] = mapped_column(
        String(32), nullable=True
    )
    billing_email_spell_open: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    ui_locale: Mapped[str | None] = mapped_column(String(8), nullable=True)
    lifetime_forge_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    roadmap_presence_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    study_reminders_consent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # When a reminder may go out. All three or none; none means any time.
    reminder_days: Mapped[list[int] | None] = mapped_column(ARRAY(SmallInteger), nullable=True)
    reminder_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    reminder_timezone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    deletion_requested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    deletion_completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )
    continuity_accepted_presence_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    profile: Mapped["Profile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    skill_nodes: Mapped[list["UserSkillNode"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    validations: Mapped[list["Validation"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    knowledge_gaps: Mapped[list["KnowledgeGap"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    forge_artifacts: Mapped[list["ForgeArtifact"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


from career_forge.db.models.forge_artifact import ForgeArtifact  # noqa: E402
from career_forge.db.models.knowledge_gap import KnowledgeGap  # noqa: E402
from career_forge.db.models.profile import Profile  # noqa: E402
from career_forge.db.models.user_skill_node import UserSkillNode  # noqa: E402
from career_forge.db.models.validation import Validation  # noqa: E402
