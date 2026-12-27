"""Unit tests — contextual mentor agent, service, and HTTP API."""

from __future__ import annotations

import pytest

from career_forge.ai.agents.mentor import MentorAgentRunnable
from career_forge.ai.executor import GraphExecutor
from career_forge.ai.factory import AgentFactory
from career_forge.ai.run import GraphRun, GraphRunResult, InMemoryGraphRunStore
from career_forge.schemas.mentor import MentorContextSnapshot, MentorResponse

class TestMentorAgent:
    @pytest.mark.asyncio
    async def test_mentor_agent_via_graph_executor(self) -> None:
        context = MentorContextSnapshot(roadmap_title="RAG", next_title="Chunking")
        executor = GraphExecutor(store=InMemoryGraphRunStore())
        run = GraphRun(
            graph_name="mentor",
            user_id="ana",
            input={"message": "what next?", "context_snapshot": context.model_dump()},
        )
        result = await executor.execute(run, stream=False)
        assert isinstance(result, GraphRunResult)
        assert result.run.status == "completed"
        mentor = MentorResponse.model_validate(result.run.output["output"])
        assert "Chunking" in mentor.reply

    def test_factory_returns_mentor_runnable(self) -> None:
        factory = AgentFactory()
        runnable = factory.get("mentor")
        assert isinstance(runnable, MentorAgentRunnable)
        assert runnable.graph_name == "mentor"


def test_only_the_demo_learner_sees_sample_progress(client) -> None:
    demo = client.get("/mentor/context", params={"user_id": "demo-ana"}).json()
    fresh = client.get("/mentor/context", params={"user_id": "mentor-fresh"}).json()
    assert demo["validation_count"] > 0
    assert (fresh["validation_count"], fresh["recent_gaps"], fresh["recent_strengths"]) == (0, [], [])


def test_post_mentor_rejects_empty_message(client) -> None:
    response = client.post("/mentor", json={"message": "   "})
    assert response.status_code == 422
