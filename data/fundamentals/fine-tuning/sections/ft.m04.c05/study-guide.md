# Study Guide — Optional Framework Path: Unsloth and LLaMA-Factory

**Chapter:** `ft.m04.c05` · **Level:** intermediate · **Priority:** recommended

## Four outcomes

1. Explain and distinguish the mechanisms in optional framework path: unsloth and llama-factory, including their limits.
2. Compare trainer workflows, supported checkpoints, licensing, version compatibility and debugging paths without assuming identical results.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Write a feature matrix and reproduce one small config equivalence check without requiring both tools.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m04.c05.md` and `../labs/ft.m04.c05/`.
