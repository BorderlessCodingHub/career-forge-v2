# Study Guide — Implementing an SFT Pipeline with Transformers and TRL

**Chapter:** `ft.m03.c01` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in implementing an sft pipeline with transformers and trl, including their limits.
2. Specify tokenizer, model checkpoint, dataset, collator, trainer, evaluation split, seed, training config and output manifest.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Inspect a minimal version-pinned SFT pipeline and explain each component; run in GPU track.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m03.c01.md` and `../labs/ft.m03.c01/`.
