# Study Guide — RAG Failure Modes and Error Boundaries

**Chapter:** `rag.m03.c01` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Map source-to-answer pipeline stages and their distinct failure boundaries.
2. Find the first recorded loss of labeled evidence using a trace.
3. Distinguish that observation from an experimentally established root cause.
4. Design controlled diagnostics for retrieval, unsupported claims, and authorization failures.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — Why the final answer is insufficient
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Why the final answer is insufficient → 3. Five common failure patterns from the source material → 4. The first-observable-loss method → 5. Case study A: a runbook that vanished
- **Check:** Where did evidence first disappear if it was in candidates but not top-k?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Case study B: candidates are good, context is bad
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Case study B: candidates are good, context is bad → 7. Case study C: evidence reached the generator → 8. The executable laboratory → 9. Designing a useful production trace → 10. A disciplined debugging playbook
- **Check:** What extra experiment would be needed before calling ranking the root cause?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Engineering trade-offs and failure responses
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 11. Engineering trade-offs and failure responses → 12. Practical exercises → 13. Knowledge check → 14. Production readiness checklist → 15. Sources and editorial verification → 16. Transition to the next chapter
- **Check:** Which claim in "Engineering trade-offs and failure responses" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m02.c05`
- Next: `rag.m03.c02`
- Source chapter: `../chapters/rag.m03.c01.md`
- Lab directory: `../labs/rag.m03.c01/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
