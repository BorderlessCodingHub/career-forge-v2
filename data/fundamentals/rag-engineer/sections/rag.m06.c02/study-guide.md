# Study Guide — GraphRAG and Multi-Hop Retrieval

**Chapter:** `rag.m06.c02` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Explain evidence-backed entities, edges, one-hop/multi-hop search, and GraphRAG global summarization.
2. Implement bounded authorized graph traversal with relation-level provenance.
3. Compare graph-assisted evidence completeness with a lexical baseline on fixed questions.
4. Justify or reject graph adoption considering cost, entity errors, and maintenance.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 6 minutes).

### Session 1 — When ordinary retrieval is not enough
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. When ordinary retrieval is not enough → 3. The graph data model: entities and evidence-backed edges → 4. Two pipelines: graph indexing and graph retrieval
- **Check:** What source proves each edge in a multi-hop chain?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Worked example: three-hop runbook evidence
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 5. Worked example: three-hop runbook evidence → 6. Build the companion laboratory → 7. Evaluate connected evidence against a simple baseline
- **Check:** When does a graph add complexity without improving answer evidence?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Production issues that are easy to underestimate
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 8. Production issues that are easy to underestimate → 9. Architecture decision: when should a graph be adopted? → 10. Knowledge check and applied exercises → 11. Takeaways and cross-volume connections
- **Check:** Which claim in "Production issues that are easy to underestimate" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m06.c01`
- Next: `rag.m06.c03`
- Source chapter: `../chapters/rag.m06.c02.md`
- Lab directory: `../labs/rag.m06.c02/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
