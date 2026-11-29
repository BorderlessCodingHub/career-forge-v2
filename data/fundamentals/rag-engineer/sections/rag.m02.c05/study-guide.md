# Study Guide — A Minimal End-to-End RAG Baseline

**Chapter:** `rag.m02.c05` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Build an end-to-end indexing-to-answering baseline preserving scope and source identities.
2. Implement reproducible retrieval, context assembly, and source attribution.
3. Distinguish extractive offline outputs from true LLM generation and their failure modes.
4. Assess retrieval quality and document security, score, and cost limitations.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 4 minutes).

### Session 1 — What counts as a RAG baseline?
- **Estimated:** 18 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. What counts as a RAG baseline? → 3. A precise mental model: six contracts → 4. The implementation: minimal pieces, explicit boundaries
- **Check:** Where should source ID and tenant scope be checked in the end-to-end path?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Evaluate the retriever before evaluating the answer
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 5. Evaluate the retriever before evaluating the answer → 6. Failure analysis: inspect the first broken contract
- **Check:** What distinguishes a deterministic extracted passage from a generated answer?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Engineering decisions: keep complexity proportional to evidence
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 7. Engineering decisions: keep complexity proportional to evidence → 8. Production notes: what the lab has not earned the right to claim → 9. Practical exercise and submission rubric → 10. Knowledge check → 11. Summary and next steps → Evidence and further reading
- **Check:** Which claim in "Engineering decisions: keep complexity proportional to evidence" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m02.c04`
- Next: `rag.m03.c01`
- Source chapter: `../chapters/rag.m02.c05.md`
- Lab directory: `../labs/rag.m02.c05/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
