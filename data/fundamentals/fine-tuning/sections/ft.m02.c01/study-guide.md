# Study Guide — Continued Pretraining vs Instruction Tuning: Choosing the Data Objective

**Chapter:** `ft.m02.c01` · **Level:** foundational · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in continued pretraining vs instruction tuning: choosing the data objective, including their limits.
2. Separate domain-adaptive continued pretraining from SFT and state why no intermediate adaptation is obligatory.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Recast one fictional domain corpus into two different dataset objectives and compare costs/risks.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m02.c01.md` and `../labs/ft.m02.c01/`.
