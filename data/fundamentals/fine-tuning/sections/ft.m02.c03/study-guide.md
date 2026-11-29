# Study Guide — Human Annotation, Synthetic Data and Label Quality

**Chapter:** `ft.m02.c03` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in human annotation, synthetic data and label quality, including their limits.
2. Compare expert annotation, assisted authoring and synthetic generation with source checks, review and disagreement handling.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Create eight small labeled synthetic examples with quality flags and provenance.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m02.c03.md` and `../labs/ft.m02.c03/`.
