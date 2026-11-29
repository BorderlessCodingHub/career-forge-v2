# Study Guide — Base vs Instruct Models: Suitability, Model Cards and Licenses

**Chapter:** `ft.m01.c02` · **Level:** foundational · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in base vs instruct models: suitability, model cards and licenses, including their limits.
2. Inspect model capabilities, chat format, size, access terms, redistribution limits and licensing uncertainty.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Complete a model-selection card for two hypothetical candidates and identify license blockers.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m01.c02.md` and `../labs/ft.m01.c02/`.
