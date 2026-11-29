# Study Guide — Full Fine-Tuning vs PEFT: Trainable Parameters and Constraints

**Chapter:** `ft.m04.c01` · **Level:** foundational · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in full fine-tuning vs peft: trainable parameters and constraints, including their limits.
2. Contrast full-parameter tuning, frozen layers and parameter-efficient adaptation for memory, storage, flexibility and quality.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Compute trainable-parameter ratios from a small toy layer and justify a PEFT baseline.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m04.c01.md` and `../labs/ft.m04.c01/`.
