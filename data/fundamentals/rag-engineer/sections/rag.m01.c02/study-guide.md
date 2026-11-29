# Study Guide — The Two Pipelines: Indexing and Answering

**Chapter:** `rag.m01.c02` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Trace indexing and answering as separate paths, identifying inputs, outputs, and failure boundaries.
2. Preserve source IDs, metadata, versions, and citations across both paths.
3. Demonstrate how document additions, updates, and deletions change the searchable snapshot.
4. Specify observability and security checks without treating retrieved content as validated evidence.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — Two questions, two lifecycles
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 1. Two questions, two lifecycles → 2. Walk through the indexing path
- **Check:** Which indexing artifact would you inspect if a deleted document still appears in search?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Walk through the answering path
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 3. Walk through the answering path → 4. Indexing and answering differ operationally → 5. Hands-on lab: run the paths separately
- **Check:** How do an index snapshot and a citation preserve document identity across paths?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Engineering decisions
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Engineering decisions → 7. Production considerations: reliability, security, and evaluation → 8. Knowledge check → 9. Takeaways and next chapter → 10. References and source provenance
- **Check:** Which claim in "Engineering decisions" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m01.c01`
- Next: `rag.m01.c03`
- Source chapter: `../chapters/rag.m01.c02.md`
- Lab directory: `../labs/rag.m01.c02/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
