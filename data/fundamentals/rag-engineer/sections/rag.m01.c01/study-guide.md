# Study Guide — What RAG Solves—and What It Does Not

**Chapter:** `rag.m01.c01` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Explain the distinction between model parameters, prompt context, and authoritative external sources.
2. Trace the indexing and answering responsibilities in a basic RAG architecture.
3. Choose between direct prompting, document retrieval, live APIs, and authorized actions for a concrete request.
4. Defend that choice using evidence requirements, trust boundaries, and a testable success criterion.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — Why this problem exists
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 1. Why this problem exists → 2. A mental model: library, librarian, and writer → 3. What RAG can improve
- **Check:** Which source of truth is appropriate for a live queue count, and why not a runbook?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — What RAG does not solve
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 4. What RAG does not solve → 5. Engineering decisions: which approach should we choose? → 6. Worked example: the Orion runbook
- **Check:** What failure remains possible even if a RAG answer includes a citation?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Production considerations, introduced early
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 7. Production considerations, introduced early → 8. Hands-on lab: choose the right architecture → 9. Knowledge check → 10. Engineering decision checklist → 11. Chapter summary → References and further reading
- **Check:** Which claim in "Production considerations, introduced early" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: none — start of this guide
- Next: `rag.m01.c02`
- Source chapter: `../chapters/rag.m01.c01.md`
- Lab directory: `../labs/rag.m01.c01/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
