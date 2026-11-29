# Study Guide — Tokens, Causal Language Modeling, Labels and Loss

**Chapter:** `ft.m01.c03` · **Level:** foundational · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in tokens, causal language modeling, labels and loss, including their limits.
2. Trace tokenization, next-token objectives, label shifting, padding masks and response-only loss on a small example.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Annotate a prompt/completion sequence with loss-included and ignored positions.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m01.c03.md` and `../labs/ft.m01.c03/`.
