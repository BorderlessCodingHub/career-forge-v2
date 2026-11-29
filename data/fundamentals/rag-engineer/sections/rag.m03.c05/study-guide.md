# Study Guide — Root-Cause Analysis and Reproducible RAG Experiments

**Chapter:** `rag.m03.c05` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Locate first observed evidence loss without claiming it proves root cause.
2. Design a paired experiment with frozen datasets, configuration, and a falsifiable hypothesis.
3. Analyze conflicting metrics, query-level regressions, and incomplete labels.
4. Produce a traceable change decision explaining evidence, security constraints, and unresolved questions.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 5 minutes).

### Session 1 — Three different questions engineers accidentally collapse
- **Estimated:** 17 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Three different questions engineers accidentally collapse → 3. Start with a falsifiable hypothesis → 4. Freeze your inputs or your comparison can lie → 5. A paired comparison is more informative than two aggregate scores
- **Check:** What inputs must remain frozen in a paired retrieval experiment?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Use traces to narrow the search, not to invent a cause
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Use traces to narrow the search, not to invent a cause → 7. Run the reproducible laboratory → 8. Turn the observations into a failure-investigation memo
- **Check:** Why is the earliest observed loss not necessarily the causal mechanism?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Beyond a retrieval-only experiment
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 9. Beyond a retrieval-only experiment → 10. Engineering trade-offs → 11. Exercises and knowledge checks → 12. Module 03 closing checklist → 13. Summary
- **Check:** Which claim in "Beyond a retrieval-only experiment" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m03.c04`
- Next: `rag.m04.c01`
- Source chapter: `../chapters/rag.m03.c05.md`
- Lab directory: `../labs/rag.m03.c05/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
