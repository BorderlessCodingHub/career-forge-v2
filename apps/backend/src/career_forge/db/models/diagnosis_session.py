"""SQLAlchemy model for multi-turn diagnosis interview sessions (HAC-44)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, CheckConstraint, DateTime, Integer, String, false, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from career_forge.db.base import Base
from career_forge.db.models.provider_switch import DIRECT_PROVIDER


class DiagnosisSessionRecord(Base):
    """Persisted DiagnosisSession between API turns."""

    __tablename__ = "diagnosis_sessions"
    __table_args__ = (
        CheckConstraint(
            "run_provider IN ('direct', 'gateway')",
            name="ck_diagnosis_sessions_run_provider",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    run_provider: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default=DIRECT_PROVIDER,
        server_default=DIRECT_PROVIDER,
    )
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="asking")
    intake: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    belief_state: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    cv_signals: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    # She removed the résumé data. Empty signals alone may be a résumé with no known word.
    cv_removed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false(),
    )
    transcript: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    round_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    diagnosis: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
