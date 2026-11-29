# Study Guide — Retrieval Metrics That Answer Different Questions

**Chapter:** `rag.m03.c03` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Calculate Precision@k, Recall@k, and MRR@k with explicit denominators and judgment rules.
2. Explain why metrics can disagree about ranking quality and evidence completeness.
3. Interpret unjudged results, multi-document requirements, and no-answer queries.
4. Compare reproducible runs by query slice and regression, stating dataset limitations.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 4 minutes).

### Session 1 — The evaluation contract comes before the metric
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. The evaluation contract comes before the metric → 3. Precision@k: how much of the displayed set is relevant? → 4. Recall@k: how much of the known relevant evidence was found? → 5. MRR@k: how quickly does the first relevant result appear? → 6. Three metrics, three distinct engineering questions
- **Check:** How can two rankings share Recall@2 but differ in MRR@2?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Worked experiment: baseline versus candidate
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 7. Worked experiment: baseline versus candidate → 8. The special case: no answer exists in the frozen corpus → 9. Judged versus unjudged: the most dangerous shortcut → 10. Code walkthrough: a measurable evaluation harness → 11. Interpretation: macro, micro, and sample size
- **Check:** Which conclusion becomes uncertain when top-k contains unjudged documents?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Production engineering decisions
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 12. Production engineering decisions → 13. Common mistakes and how to debug them → 14. Exercises, assessments, and completion evidence → 15. Field checklist → 16. Summary and next chapter
- **Check:** Which claim in "Production engineering decisions" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m03.c02`
- Next: `rag.m03.c04`
- Source chapter: `../chapters/rag.m03.c03.md`
- Lab directory: `../labs/rag.m03.c03/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
