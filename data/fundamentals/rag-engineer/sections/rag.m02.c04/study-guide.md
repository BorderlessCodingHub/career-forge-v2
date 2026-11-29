# Study Guide — Lexical Retrieval and BM25

**Chapter:** `rag.m02.c04` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Explain BM25 using term frequency, document rarity, length normalization, and tokenization.
2. Implement a reproducible inverted index and inspect deterministic scores and rankings.
3. Evaluate exact identifiers, paraphrases, and missing-evidence queries with relevance judgments.
4. Choose a lexical baseline and state when semantic or hybrid retrieval needs evaluation.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 4 minutes).

### Session 1 — Lexical retrieval is not “just Ctrl+F”
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Lexical retrieval is not “just Ctrl+F” → 3. The BM25 mental model → 4. The complete retrieval path
- **Check:** Why can an analyzer lose an exact error code?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Implementing the baseline in Python
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 5. Implementing the baseline in Python → 6. Read the experiment, not just the green checks → 7. Evaluation contracts → 8. Design decisions: where does BM25 fit?
- **Check:** What does BM25 fail to learn about paraphrases without additional signals?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Production engineering notes
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 9. Production engineering notes → 10. Exercises and knowledge checks → 11. Assessment rubric → 12. Summary and next step → 13. Source provenance and further reading
- **Check:** Which claim in "Production engineering notes" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m02.c03`
- Next: `rag.m02.c05`
- Source chapter: `../chapters/rag.m02.c04.md`
- Lab directory: `../labs/rag.m02.c04/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
