"""Evidence she picks for the Tutor or for a shared copy (LABS01-251).

What looks sensitive is hidden, unless she chose to reveal that item. Deleting
the evidence takes it out of every copy already shared.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from career_forge.db.models.forge_access_token import ForgeAccessToken
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.study import StudyEvidence
from career_forge.errors import ConflictError, NotFoundError
from career_forge.schemas.study import EvidencePick
from career_forge.services.sensitive_data import hide_sensitive


def pick_evidence(
    session: Session, pick: EvidencePick, *owned: Any,
    reviewed_at: dict[uuid.UUID, datetime] | None = None,
) -> list[StudyEvidence]:
    """The picked rows, detached and ready to leave. ``owned`` limits whose they are."""
    if not pick.evidence_ids:
        return []
    rows = session.scalars(
        select(StudyEvidence)
        .where(*owned, StudyEvidence.id.in_(pick.evidence_ids))
        .order_by(StudyEvidence.created_at),
    ).all()
    if len(rows) != len(set(pick.evidence_ids)):
        raise NotFoundError("Evidence not found")
    revealed = set(pick.reveal_ids)
    if reviewed_at is not None and any(
        row.id in revealed and reviewed_at.get(row.id) != row.updated_at for row in rows
    ):
        raise ConflictError("Review the current evidence before disclosing sensitive text")
    return [
        StudyEvidence(
            id=row.id,
            skill_node_id=row.skill_node_id,
            kind=row.kind,
            title=row.title if row.id in revealed else hide_sensitive(row.title),
            body=row.body if row.id in revealed else hide_sensitive(row.body),
        )
        for row in rows
    ]


def withdraw_evidence(session: Session, user_id: uuid.UUID, evidence_id: uuid.UUID) -> None:
    """In the caller's transaction, erase it from every copy of this learner.

    The caller holds her row, as creating a link does, so no copy slips by.
    """
    copies = session.scalars(
        select(ForgeAccessToken)
        .join(ForgeArtifact, ForgeArtifact.id == ForgeAccessToken.artifact_id)
        .where(
            ForgeArtifact.user_id == user_id,
            ForgeAccessToken.shared_snapshot.contains({"evidence": [{"id": str(evidence_id)}]}),
        ),
    )
    for copy in copies:
        kept = [item for item in copy.shared_snapshot["evidence"] if item["id"] != str(evidence_id)]
        copy.shared_snapshot = {**copy.shared_snapshot, "evidence": kept}
