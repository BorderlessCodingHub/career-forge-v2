# Study Guide — Instruction Schemas, Conversation Roles and Chat Templates

**Chapter:** `ft.m02.c02` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in instruction schemas, conversation roles and chat templates, including their limits.
2. Validate prompt-completion and chat-message formats with model-specific templates and correct training-time special tokens.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Write a dataset validator and inspect five tokenized examples for role, EOS and mask mistakes.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m02.c02.md` and `../labs/ft.m02.c02/`.
