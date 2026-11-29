"""LABS01-225 — publish Agent Engineering as Fundamentals sections.

Seam: FundamentalsManifest accepts data/fundamentals/agent-engineer/manifest.json.
Seam: assess_section is ready for every published chapter, with chapter bytes and the lab entrypoint matching Volume 03.
The English edition stays the short guide.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

from career_forge.paths import fundamentals_content_dir
from career_forge.schemas.fundamentals_ingestion import (
    FundamentalsManifest,
    FundamentalsSectionMeta,
)
from career_forge.services.fundamentals import load_fundamentals
from career_forge.services.fundamentals_ingestion import assess_section

# Volume 03 manifest + chapter files. checkpoint_id is the module id.
# chapter_sha256 is the chapter file. lab_sha256 is labs/{id}/run_lab.py.
_VOLUME_03 = (
    (1, 'agent.m01.c01', 'Agents, Chatbots and Deterministic Workflows', 'agent.m01', 'agent.m01', '9aebc4d11d7aaa6b4f2e2ba240d655b6b99d6a16b2ae173883e421f30b58a4ae', 'f5752b902d20a50c04a434bbb3de8ebc35f40fc41db0cbac0f4ae588630d3fb9',),
    (2, 'agent.m01.c02', 'Agent Anatomy: Goals, Planning, Routing and Stop Conditions', 'agent.m01', 'agent.m01', 'f0147dbba42c310c06b6493d16ff546e5347668fd21f9874c74fb8d6e40110fd', '04432324a94d72701bb37613accb3db9bfef4c21265ebc04769d1779db37c4a9',),
    (3, 'agent.m01.c03', 'Tool Calling Lifecycle: Definitions, Arguments and Results', 'agent.m01', 'agent.m01', '7f0c74539a91398eadc15fccfa6ecfc339272cb6808fee51848bd947bcd0b9b5', '34c155bd29ea5edd68c82af2b654ff5b81cf4c2c97bb44a75d87e4e905839411',),
    (4, 'agent.m01.c04', 'Structured Output and Boundary Validation with Pydantic', 'agent.m01', 'agent.m01', '2799bd1dbe3be2448ff1a6acb3a964acff3ffbe14ae7f890749a984d5fe37e8d', '0c0fecbfc035e672100123d9ce5c94038ff8b7db8681bcec78c9424500ca0e5c',),
    (5, 'agent.m01.c05', 'Scope, Success Criteria and a Minimal Agent Baseline', 'agent.m01', 'agent.m01', 'b4c7f05bab5dc6aad5554ad3dd3f5a931dda8a7448dda64ca2595c16c218f794', 'e4c3c452b54108139b34501d8822b44f4c1bef8f582cb97f9180d6e4ebce453d',),
    (6, 'agent.m02.c01', 'Python Async Foundations: Concurrency, Timeouts and Cancellation', 'agent.m02', 'agent.m02', 'ec753ab60e3aaef77d54dce32240dc726b8fecd69b6ecf4da51aad8a227e1617', '4a55e736c00ffdd7e3f95f0a09b49512dfd5f23edfb498c8aec4cb97676f948e',),
    (7, 'agent.m02.c02', 'Orchestration Options: Plain Python, LangChain and LangGraph', 'agent.m02', 'agent.m02', '514c3058d5598ac4e1114a80bf99074887f77116e2dd3f7f260834c842bb28f7', 'a16eef38542cdf10d6c7d24db283cf0176588ea000a49187743742762976b790',),
    (8, 'agent.m02.c03', 'LangGraph State, Nodes, Edges and Reducers', 'agent.m02', 'agent.m02', '501dd72677c072cdb02f8658a504dab9d098323090fed7f97b39fd8152f8bd2d', 'fb18938ff5a1dd9204c7df2b2a4e7960bc0e95456eca2a60ca2aed15a6a667a1',),
    (9, 'agent.m02.c04', 'Sequential, Conditional and Iterative Workflows', 'agent.m02', 'agent.m02', 'eebf1333444e215cba02ae0428a4a828a98ff61760ce95fee8f16cc09a909ec1', '63b40c6a438cc5045fc2e134242b602e9d3d26cd5d0b6a79e5586fc57cfcf4cf',),
    (10, 'agent.m02.c05', 'Parallel Fan-Out, State Merge and Execution Boundaries', 'agent.m02', 'agent.m02', '42d979f5ba7f3b7b19a2dde2f4a4a90bc988ff5b1346ac76ffb6935691aa8d02', '0c7bfbf470008c186508f24c963cda734fc844482218fef2dff13cd234a40f12',),
    (11, 'agent.m03.c01', 'Context, Conversation History and Agent Memory', 'agent.m03', 'agent.m03', '7f0d072be626812a84fc9817cd7ae24ab08c841203cbca4977ab84098f4d7a48', 'd0f211125df32f7a21c0a6282b4c240ee460d1070bcee3425095b9b5d1cef392',),
    (12, 'agent.m03.c02', 'Checkpointers, Threads and Durable Execution', 'agent.m03', 'agent.m03', 'bdfc47b8264874de38aba5d3912ca5bfed53c6af3fa6b30db221a3db4dacb277', '68857c6f75c11ba9f679a46a867149a0cbeaaa706acfee46af3a4686d86c0bd1',),
    (13, 'agent.m03.c03', 'Long-Term Stores, Retention and Memory Isolation', 'agent.m03', 'agent.m03', 'acdbf7372268a3452190e79fd0c502f04032f6d58cfb5802dca779565de8703c', '430b31d2c27a2f94fa68dc170d3e746828c7bab550225adaf3c5ff6edab9f5cd',),
    (14, 'agent.m03.c04', 'Databases, State Consistency and Concurrent Runs', 'agent.m03', 'agent.m03', 'c3f4063e9434d572bef90b3f74f5aa9db02c7a572d5618824e4b12c958c90938', 'f8c9871f80e77351e18484e8ec33c802ac11bdcbe3859ad536d8f03c11f9ec52',),
    (15, 'agent.m03.c05', 'RAG as a Tool: External Knowledge and Source Boundaries', 'agent.m03', 'agent.m03', 'c01bd6ffba719f33eac31a5d71bcd5b1bdd7122758a6710bffa3b8f5cd3c84f4', '826bb6f9e95ca71ddba53101c1397d74906d028ed1b12df316b4f5fc594b29eb',),
    (16, 'agent.m04.c01', 'Bounded Autonomy: Plans, Iteration and Resource Budgets', 'agent.m04', 'agent.m04', '3f076b9a0cbef55f408864dafd26927c2aa38385a7de2f345fb6c3b7f44a2e35', '9bfb60cb18d16265e2d71d27854ca3945ba0e401b3c91b8c92836089304f8536',),
    (17, 'agent.m04.c02', 'Human-in-the-Loop: Interrupt, Review, Approve and Resume', 'agent.m04', 'agent.m04', '80467f2e4aeb608bfedb4ffd480dfe1af8071b1858cf2b96e7596a8cb049fd49', '0734b9ddd4ad21d73c2b1268f29b81a105e41a1317046bc2e94a5c22738339bd',),
    (18, 'agent.m04.c03', 'Tool Failures, Retries, Timeouts and Fallbacks', 'agent.m04', 'agent.m04', '75e75123a26b5db4e0fd6a2475886bc275ea1b6ea7d388408b08a9bfa4b4ccc3', 'e6773bd95830bba9c8d0834ebaa78aa7119588192c9df3f6788252a55e16d1e5',),
    (19, 'agent.m04.c04', 'Resumability, Idempotency and Safe Side Effects', 'agent.m04', 'agent.m04', 'f498fb595e835ae90d18fe1e65e91f2395f21f56281057feefc199ade78308f6', '0c9fa09aa0e9628fd0e1a65a5bb2119ec348474b4b7e7b7786b759d3a52108e9',),
    (20, 'agent.m04.c05', 'Multi-Agent Delegation, Handoffs and Complexity Limits', 'agent.m04', 'agent.m04', 'a0313202a98ee225cb4d1c2d6bfcd6dd404e2bc393074b6f68ebe6b4c6644291', '52a24bd34c2f84ff8addf4786104716b6f3ad452034ed7c35b6741ba35b87e99',),
    (21, 'agent.m05.c01', 'Threat Modeling Agentic Systems and Trust Boundaries', 'agent.m05', 'agent.m05', '3f872e5ec578224ec9681ba531d9fb6ea92dee7776359a6dacf28d513b46d192', 'cd56644f323c1b238b369633c6f4814c9e0afce2e3b18f76c3ce8434939eb34c',),
    (22, 'agent.m05.c02', 'Tool Authorization, Least Privilege and Secret Handling', 'agent.m05', 'agent.m05', '397d3ca4aa01d4bb97470397f4197cfd7c67219988ae78f09989acebe5895324', '5cc1befe5d4525cb0ee8fe597692d80c0fde271bbe428235aa3883c8e959f88e',),
    (23, 'agent.m05.c03', 'Prompt Injection in Untrusted Tool Results', 'agent.m05', 'agent.m05', '8b17ffe3e68ba3624df5f763442f8e2d8d0e5e28c49f19bc80f00743ae595fe4', '6b8955fb47d997fedad55b5d52751668f931058f024c3311062a8213902429e5',),
    (24, 'agent.m05.c04', 'Task Success, Tool Selection and Trajectory Evaluation', 'agent.m05', 'agent.m05', '103960047aa3c8b7f797ed827ff0871693f67280a9e0b765df4742a923fb1a05', '6c7c43718f37d7b76064551b37874054444e397b11d3ee24fbd7042af1689d5b',),
    (25, 'agent.m05.c05', 'Tracing, Debugging, Redaction and Run History', 'agent.m05', 'agent.m05', '2db65a545f29cd1685312835ce72042baf12043ad309a416f8d41da467bc6121', 'b2a7e3117d0c7c4b4a92887b858622a61400e806288d9597d4ece6418013c5bc',),
    (26, 'agent.m06.c01', 'Service Architecture: API Contracts, Sessions and Async Runs', 'agent.m06', 'agent.m06', '9b01d8fa7300a3d38a50b59ffeb581ade60c78d825f8673ad2ac95dbf89ecb80', '951fcdae2c0d4f57627b85836bb8763d154670fd49e83762c65403007af77997',),
    (27, 'agent.m06.c02', 'Packaging, Configuration and Reproducible Deployment', 'agent.m06', 'agent.m06', '2930464383d2c407092445ed9ddd23882c69fd24ffc21eca82fb10faca6af94f', '779063ee30a70ef894494153900e873fa7ef1e195b2d9bdfdde684b048fa6f02',),
    (28, 'agent.m06.c03', 'CI/CD, Agent Regression Tests and Rollback', 'agent.m06', 'agent.m06', '8b78d9eba621ac5baf71fb0f9f18a5d38b5207badfac33ee4798892297000386', '0639896d449c23121506c4a5794617877e4ef4281bf36c0c5aa901a0e0faebec',),
    (29, 'agent.m06.c04', 'Operational Limits: Latency, Tokens, Spend and Runaway Loops', 'agent.m06', 'agent.m06', 'e5a7cbac70ccb0c28b74a9d97a27b8b7264d4dc8983d31d0b3614c07ba7da1b3', '0c5cfdee3769ad451076732f77d09b7bbb36f979229ced30f7668d8cf89bcc02',),
    (30, 'agent.m06.c05', 'Production Readiness Review: Agent versus Simpler Workflow', 'agent.m06', 'agent.m06', '1cd9113f34d5591fa0b6fa785715eadcffc307d28371898335e039e7fc5e8c72', '02855d095f0f28e819d7442d5f4beeb1b0fe7647ce69589d1abb24603f7d5ac6',),
)


def _goal_dir() -> Path:
    return fundamentals_content_dir() / "agent-engineer"


def test_agent_engineer_manifest_lists_every_volume_chapter_in_order() -> None:
    manifest = FundamentalsManifest.model_validate_json(
        (_goal_dir() / "manifest.json").read_text(encoding="utf-8")
    )

    assert manifest.goal_id == "agent-engineer"
    assert manifest.canonical_source == "chapters"
    assert [
        (section.order, section.id, section.title, section.module, section.checkpoint_id)
        for section in manifest.sections
    ] == [
        (order, chapter_id, title, module, checkpoint_id)
        for order, chapter_id, title, module, checkpoint_id, _chapter_sha, _lab_sha in _VOLUME_03
    ]


def test_every_agent_engineer_section_is_ready_with_verbatim_chapter_and_lab() -> None:
    goal = _goal_dir()
    for (
        _order,
        chapter_id,
        _title,
        module,
        _checkpoint_id,
        chapter_sha,
        lab_sha,
    ) in _VOLUME_03:
        section = goal / "sections" / chapter_id
        report = assess_section(section)
        assert report.ready is True, (chapter_id, report.missing)
        assert report.missing == []

        meta = FundamentalsSectionMeta.model_validate_json(
            (section / "meta.json").read_text(encoding="utf-8")
        )
        assert meta.id == chapter_id
        assert meta.module == module
        assert meta.checkpoint_id == module
        assert meta.source_chapter == f"chapters/{chapter_id}.md"
        assert meta.lab_path == "lab/"
        assert meta.study_guide_path == "study-guide.md"
        assert meta.study_session_count == 3

        chapter = (section / "chapter.md").read_bytes()
        assert hashlib.sha256(chapter).hexdigest() == chapter_sha
        lab = (section / "lab" / "run_lab.py").read_bytes()
        assert hashlib.sha256(lab).hexdigest() == lab_sha

        guide = (section / "study-guide.md").read_text(encoding="utf-8")
        assert guide in chapter.decode(encoding="utf-8")
        assert guide.startswith("### Four assessable learning objectives\n")
        assert "### Three-session study route" in guide
        assert "VOLUME-CONSOLIDATED.md" not in meta.source_chapter


def test_agent_engineer_guide_serves_published_chapters() -> None:
    english = load_fundamentals("agent-engineer", "en")

    assert english is not None
    assert english.locale == "en"
    assert len(english.sections) == 30
    assert english.sections[0].id == "agent.m01.c01"
    assert english.body_markdown.startswith(
        "# Agents, Chatbots and Deterministic Workflows\n"
    )
    assert "goal_id:" not in english.body_markdown

