# Study Guide — Agentic Retrieval and Self-Correction Loops

**Chapter:** `rag.m06.c03` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Distinguish one-shot RAG, deterministic corrective workflows, and LLM-directed agents.
2. Implement bounded retrieve–grade–rewrite–route cycles with authorization and evidence checks.
3. Compare answerability, tool calls, budgets, and abstentions on fixed cases.
4. Defend an autonomy decision with evidence and explicit operational limits.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 4 minutes).

### Session 1 — Why one-shot retrieval can fail
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Why one-shot retrieval can fail → 3. Three architectures that should not be conflated → 4. Mapping the original source to a dependable design → 5. Grading retrieved evidence without confusing scores → 6. Query correction and tool choice
- **Check:** What makes a correction loop stop safely?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Termination rules and bounded resource use
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 7. Termination rules and bounded resource use → 8. The executable Python laboratory → 9. How to evaluate agentic retrieval properly → 10. From a Python controller to LangGraph
- **Check:** When does an adaptive workflow lose to a deterministic retry policy?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — What “self-correction” means in research papers
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 11. What “self-correction” means in research papers → 12. Production failure modes → 13. Engineering decision record → 14. Knowledge check and exercises → 15. Summary → 16. Source provenance and further reading
- **Check:** Which claim in "What “self-correction” means in research papers" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m06.c02`
- Next: `rag.m06.c04`
- Source chapter: `../chapters/rag.m06.c03.md`
- Lab directory: `../labs/rag.m06.c03/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
