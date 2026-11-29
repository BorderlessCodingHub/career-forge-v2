# Study Guide — Hybrid Search and Reciprocal Rank Fusion

**Chapter:** `rag.m04.c01` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Explain complementary lexical and semantic retrieval errors.
2. Calculate and implement Reciprocal Rank Fusion over stable document ranks.
3. Compare lexical, semantic, and fused rankings using the same labeled questions.
4. Justify when the additional fusion complexity is warranted and when it fails.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — Why hybrid retrieval exists
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 1. Why hybrid retrieval exists → 2. The score-comparison problem → 3. How Reciprocal Rank Fusion works → 4. A minimal Python implementation → 5. Worked comparison: what changes after fusion? → 6. Evaluation: define success before tuning
- **Check:** Why should BM25 and embedding scores not be averaged without calibration?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Engineering decisions and trade-offs
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 7. Engineering decisions and trade-offs → 8. Production considerations → 9. Hands-on laboratory → 10. Knowledge check → 11. Key takeaways → Sources and further reading
- **Check:** When could RRF worsen a result despite combining two retrievers?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m03.c05`
- Next: `rag.m04.c02`
- Source chapter: `../chapters/rag.m04.c01.md`
- Lab directory: `../labs/rag.m04.c01/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
