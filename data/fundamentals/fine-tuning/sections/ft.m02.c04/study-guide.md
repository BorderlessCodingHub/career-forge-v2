# Study Guide — Splits, Deduplication, Leakage and Data Quality Testing

**Chapter:** `ft.m02.c04` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in splits, deduplication, leakage and data quality testing, including their limits.
2. Plan train/dev/test splits, near-duplicate analysis, group boundaries, contamination risks and deterministic data manifests.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Detect planted leakage and duplicate samples; justify grouping choices.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m02.c04.md` and `../labs/ft.m02.c04/`.
