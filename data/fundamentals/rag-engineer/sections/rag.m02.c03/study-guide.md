# Study Guide — Metadata Filtering and Retrieval Scope

**Chapter:** `rag.m02.c03` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Design metadata that separates optional discovery filters from mandatory access restrictions.
2. Compare pre-ranking and post-ranking filtering and demonstrate top-k starvation.
3. Enforce tenant and role scope from a trusted identity, including permission changes.
4. Test provenance and filtering behavior while recognizing index-specific limitations.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 4 minutes).

### Session 1 — Metadata is part of the retrieval contract
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Metadata is part of the retrieval contract → 3. Mechanics: where filtering changes ranking
- **Check:** Why can filtering after top-k return fewer usable results?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Authorization is a security boundary, not a search preference
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 4. Authorization is a security boundary, not a search preference → 5. Building the standard-library lab → 6. Backend mechanics: not all filters run the same way
- **Check:** Who is allowed to establish the tenant restriction for a query?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Production design checklist
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 7. Production design checklist → 8. Exercises and knowledge checks → 9. Assessment rubric → 10. Summary and next step → 11. Source provenance and further reading
- **Check:** Which claim in "Production design checklist" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m02.c02`
- Next: `rag.m02.c04`
- Source chapter: `../chapters/rag.m02.c03.md`
- Lab directory: `../labs/rag.m02.c03/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
