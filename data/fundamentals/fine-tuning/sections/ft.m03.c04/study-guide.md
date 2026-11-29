# Study Guide — Overfitting, Forgetting and Training Failure Diagnosis

**Chapter:** `ft.m03.c04` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in overfitting, forgetting and training failure diagnosis, including their limits.
2. Interpret learning curves, memorization, forgetting and instruction-following regressions; choose validation checks and early stopping criteria.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Diagnose three fixture curves and identify what additional tests would prove a regression.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m03.c04.md` and `../labs/ft.m03.c04/`.
