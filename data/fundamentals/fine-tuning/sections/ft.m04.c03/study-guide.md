# Study Guide — Quantization and QLoRA: Correct Concepts and Limitations

**Chapter:** `ft.m04.c03` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in quantization and qlora: correct concepts and limitations, including their limits.
2. Distinguish weight quantization, 4-bit loading, low-rank training adapters, compute precision and dequantization/merge constraints.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Compare a documented 4-bit LoRA setup with a non-quantized adapter setup and list unsupported claims.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m04.c03.md` and `../labs/ft.m04.c03/`.
