# Study Guide — When NOT to Fine-Tune: Prompting, RAG, Tools and Baselines

**Chapter:** `ft.m01.c04` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in when not to fine-tune: prompting, rag, tools and baselines, including their limits.
2. Write a falsifiable adaptation hypothesis and compare data freshness, behavior control, budget, deployment and maintenance across options.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Produce a one-page ADR with baseline metrics and a go/no-go rule for training.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m01.c04.md` and `../labs/ft.m01.c04/`.
