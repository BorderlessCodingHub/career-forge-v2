# Study Guide — RAG Service Architecture and Deployment Boundaries

**Chapter:** `rag.m05.c01` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Separate API, indexing worker, storage, retrieval, and generation boundaries.
2. Design idempotent asynchronous ingestion with visible job states and consistent versions.
3. Enforce trusted identity and scope across indexing and query operations.
4. Test health, failure, and deployment contracts while distinguishing a local demo from production.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 5 minutes).

### Session 1 — Why two kinds of work should not accidentally share a critical path
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Why two kinds of work should not accidentally share a critical path → 3. A reference architecture and trust boundaries → 4. Define contracts before choosing frameworks → 5. The asynchronous ingestion lifecycle
- **Check:** Why should the ingestion worker not share request latency with the answering API?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — The retrieval and generation ports
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. The retrieval and generation ports → 7. Health endpoints, readiness and dependency scope → 8. Packaging and deployment boundaries → 9. Operational signals needed to diagnose the boundaries → 10. Reliability decisions are contracts, not labels
- **Check:** What does a local SQLite worker not prove about distributed execution?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Run the laboratory
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 11. Run the laboratory → 12. Engineering decision records → 13. Exercises and assessment rubric → 14. Troubleshooting quick reference → 15. Knowledge check → 16. Further reading and source attribution → 17. Bridge to the next chapter
- **Check:** Which claim in "Run the laboratory" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m04.c05`
- Next: `rag.m05.c02`
- Source chapter: `../chapters/rag.m05.c01.md`
- Lab directory: `../labs/rag.m05.c01/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
