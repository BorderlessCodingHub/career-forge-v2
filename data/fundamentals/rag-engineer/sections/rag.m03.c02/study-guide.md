# Study Guide — Building Evaluation Questions and Relevance Judgments

**Chapter:** `rag.m03.c02` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Define a frozen retrieval evaluation collection, annotation policy, and expected artifacts.
2. Distinguish graded relevance from unjudged items and incomplete evidence sets.
3. Create and audit answerable, multi-evidence, and no-answer questions.
4. Export versioned qrels while checking duplication, disagreement, and corpus drift.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 4 minutes).

### Session 1 — Begin with an information need, not a search query string
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Begin with an information need, not a search query string → 3. The three pieces of a retrieval test collection → 4. Relevance is not binary by default → 5. One question may need more than one document
- **Check:** How does unjudged differ from judged irrelevant?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Annotation protocol: independent review and adjudication
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Annotation protocol: independent review and adjudication → 7. Build a representative test mix → 8. Worked example: the reproducible query-label lab
- **Check:** What makes a question unsuitable for a held-out benchmark?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Engineering decisions and trade-offs
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 9. Engineering decisions and trade-offs → 10. Production notes: reliability, security and governance → 11. Knowledge checks and exercises → 12. Field checklist for an evaluation-dataset review → 13. Summary and next chapter
- **Check:** Which claim in "Engineering decisions and trade-offs" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m03.c01`
- Next: `rag.m03.c03`
- Source chapter: `../chapters/rag.m03.c02.md`
- Lab directory: `../labs/rag.m03.c02/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
