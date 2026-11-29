# Study Guide — Adapter Artifacts: Save, Load, Merge and Compatibility

**Chapter:** `ft.m06.c01` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in adapter artifacts: save, load, merge and compatibility, including their limits.
2. Package adapters with base checkpoint, tokenizer, template, configuration and expected outputs; explain merge and mismatch risks.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Simulate adapter swap and verify that manifest/checksums select the intended model.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m06.c01.md` and `../labs/ft.m06.c01/`.
