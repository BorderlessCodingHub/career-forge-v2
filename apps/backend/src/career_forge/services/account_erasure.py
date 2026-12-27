"""Offline processing of one confirmed deletion, while application writers are stopped.

The operator must reconcile retention and any external obligations first. No time
limit, scheduled deletion or remote service action is inferred from settings.
"""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from career_forge.db.models.coding_agent_connect import CodingAgentConnect
from career_forge.db.models.diagnosis_session import DiagnosisSessionRecord
from career_forge.db.models.email_otp import AGENT_OTP_PROVIDER, EMAIL_OTP_PROVIDER, EmailOtp
from career_forge.db.models.forge_artifact import ForgeArtifact
from career_forge.db.models.graph_run import GraphRunRecord
from career_forge.db.models.knowledge_gap import KnowledgeGap
from career_forge.db.models.learner_agent_access import LearnerAgentAccess
from career_forge.db.models.learner_agent_credential import LearnerAgentCredential
from career_forge.db.models.learner_feedback import LearnerFeedbackNote
from career_forge.db.models.oauth_authorization import OAuthAuthorization
from career_forge.db.models.pending_email_adopt import PendingEmailAdopt
from career_forge.db.models.profile import Profile
from career_forge.db.models.study import (
    ConversationMessage,
    DismissedSuggestion,
    OpenAssessment,
    StudyEvidence,
    StudyPosition,
)
from career_forge.db.models.usage_monthly import GLOBAL_USAGE_USER_ID, UsageMonthly
from career_forge.db.models.user import User
from career_forge.db.models.user_skill_node import UserSkillNode
from career_forge.db.models.validation import Validation
from career_forge.errors import ConflictError


_BY_CREDENTIAL = (LearnerAgentAccess, CodingAgentConnect)
_BY_USER = (
    LearnerAgentCredential, OAuthAuthorization, LearnerFeedbackNote,
    ConversationMessage, DismissedSuggestion, OpenAssessment, StudyEvidence,
    StudyPosition, Validation, KnowledgeGap, UserSkillNode, ForgeArtifact, Profile,
)
_BY_EXTERNAL_ID = (GraphRunRecord, DiagnosisSessionRecord, UsageMonthly)
# A test compares this with the tables that name a learner.
ERASED_TABLES = {
    model.__tablename__
    for model in (*_BY_CREDENTIAL, *_BY_USER, *_BY_EXTERNAL_ID, PendingEmailAdopt)
}


def waiting_requests(session: Session) -> list[tuple[UUID, datetime]]:
    """Confirmed requests nobody processed yet, oldest first. No contact data."""
    return [
        (user_id, requested_at)
        for user_id, requested_at in session.execute(
            select(User.id, User.deletion_requested_at)
            .where(User.deletion_requested_at.is_not(None), User.deletion_completed_at.is_(None))
            .order_by(User.deletion_requested_at),
        )
    ]


def complete_request(session: Session, user_id: UUID, requested_at: datetime) -> datetime:
    """Match the exact request under lock. The caller owns commit or rollback."""
    user = session.get(User, user_id, with_for_update=True, populate_existing=True)
    if (
        user is None or not user.external_id or user.external_id == GLOBAL_USAGE_USER_ID
        or not user.deletion_requested_at or user.deletion_requested_at != requested_at
    ):
        raise ConflictError("No matching confirmed deletion request")
    if user.deletion_completed_at:
        return user.deletion_completed_at

    credentials = select(LearnerAgentCredential.id).where(LearnerAgentCredential.user_id == user_id)
    for model in _BY_CREDENTIAL:
        session.execute(delete(model).where(model.credential_id.in_(credentials)))
    for owned in _BY_USER:
        session.execute(delete(owned).where(owned.user_id == user_id))
    for record in _BY_EXTERNAL_ID:
        session.execute(delete(record).where(record.user_id == user.external_id))
    session.execute(delete(PendingEmailAdopt).where(
        PendingEmailAdopt.external_id == user.external_id,
    ))
    if user.email:
        session.execute(delete(EmailOtp).where(
            EmailOtp.email == user.email,
            EmailOtp.provider.in_((EMAIL_OTP_PROVIDER, AGENT_OTP_PROVIDER)),
        ))

    # Keep a closed identity for the receipt, audit references and denial of
    # stale sessions. Financial records and operator audit are separate.
    user.display_name = "Deleted"
    user.email = user.phone = user.password_hash = None
    user.email_confirmed_at = user.study_reminders_consent_at = None
    user.borderless_user_id = user.borderless_access_token = user.borderless_refresh_token = None
    user.membership_read_failed_at = user.operator_membership_label = None
    user.membership_label = "external"
    user.membership_entitled = False
    user.ui_locale = None
    user.reminder_days = user.reminder_time = user.reminder_timezone = None
    user.lifetime_forge_started_at = user.roadmap_presence_at = None
    user.continuity_accepted_presence_at = None
    user.deletion_completed_at = datetime.now(UTC)
    session.flush()
    return user.deletion_completed_at
