"""Thin HTTP routers — no business logic."""

from fastapi import APIRouter

from career_forge.api import (
    agent_credentials,
    auth,
    billing,
    demo,
    diagnosis,
    diagnosis_interview,
    feedback,
    forge,
    forge_links,
    fundamentals,
    health,
    knowledge_gaps,
    learn,
    me_forges,
    me_profile,
    mentor,
    mentor_report,
    mcp,
    mock_interview,
    oauth,
    oauth_metadata,
    operator,
    privacy,
    reference,
    roadmap,
    study,
    tutor,
    validation,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(oauth.router, prefix="/oauth", tags=["oauth"])
api_router.include_router(oauth_metadata.router)
api_router.include_router(mcp.router)
api_router.include_router(operator.router, prefix="/operator", tags=["operator"])
api_router.include_router(billing.router, prefix="/billing", tags=["billing"])
api_router.include_router(demo.router, prefix="/demo", tags=["demo"])
api_router.include_router(diagnosis.router, prefix="/diagnosis", tags=["diagnosis"])
api_router.include_router(
    diagnosis_interview.router,
    prefix="/diagnosis",
    tags=["diagnosis-interview"],
)
api_router.include_router(forge.router, prefix="/forge", tags=["forge"])
api_router.include_router(me_forges.router, prefix="/me", tags=["me"])
api_router.include_router(me_profile.router, prefix="/me", tags=["me"])
api_router.include_router(privacy.router, prefix="/me", tags=["me"])
api_router.include_router(feedback.router, prefix="/me", tags=["me"])
api_router.include_router(agent_credentials.router, prefix="/me", tags=["me"])
api_router.include_router(forge_links.router, tags=["forge-links"])
api_router.include_router(reference.router, prefix="/reference", tags=["reference"])
api_router.include_router(learn.router, prefix="/learn", tags=["learn"])
api_router.include_router(fundamentals.router, prefix="/fundamentals", tags=["fundamentals"])
api_router.include_router(roadmap.router, prefix="/roadmap", tags=["roadmap"])
api_router.include_router(study.router, prefix="/study", tags=["study"])
api_router.include_router(validation.router, prefix="/validation", tags=["validation"])
api_router.include_router(mentor.router, prefix="/mentor", tags=["mentor"])
api_router.include_router(
    mentor_report.router,
    prefix="/mentor-report",
    tags=["mentor-report"],
)
api_router.include_router(mock_interview.router, prefix="/mock-interview", tags=["mock-interview"])
api_router.include_router(
    knowledge_gaps.router, prefix="/knowledge-gaps", tags=["knowledge-gaps"]
)
api_router.include_router(tutor.router, prefix="/tutor", tags=["tutor"])
