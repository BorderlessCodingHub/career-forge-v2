# Study Guide — Freshness, Upserts and Index Lifecycle

**Chapter:** `rag.m04.c05` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Distinguish source freshness, index visibility, and erasure responsibilities.
2. Build versioned upserts, tombstones, idempotent replay, and coherent publication.
3. Test interrupted updates and determine which changes require re-encoding.
4. Design rollback, audit, revalidation, and data-retention operations.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 6 minutes).

### Session 1 — Separate the source of truth from the search index
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Separate the source of truth from the search index → 3. Choose document and chunk identities that survive changes → 4. Upserts are a contract, not just an API method → 5. Deletion, tombstones and resurrection prevention
- **Check:** When may metadata change without regenerating representations?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Publish coherent generations instead of serving half-built indexes
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Publish coherent generations instead of serving half-built indexes → 7. Incremental indexing versus full reindexing → 8. Practical lab — Versioned index lifecycle
- **Check:** How can a stale published index be prevented from serving deleted content?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Observe freshness, convergence and deletion separately
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 9. Observe freshness, convergence and deletion separately → 10. Engineering decisions: keep, replace or migrate → 11. Knowledge check and applied exercises → 12. Summary and further reading
- **Check:** Which claim in "Observe freshness, convergence and deletion separately" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m04.c04`
- Next: `rag.m05.c01`
- Source chapter: `../chapters/rag.m04.c05.md`
- Lab directory: `../labs/rag.m04.c05/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
