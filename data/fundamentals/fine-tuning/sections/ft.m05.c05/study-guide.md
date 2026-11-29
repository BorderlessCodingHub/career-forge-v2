# Study Guide — Alignment Evaluation: Helpfulness, Safety, Robustness and Trade-offs

**Chapter:** `ft.m05.c05` · **Level:** intermediate · **Priority:** core

## Four outcomes

1. Explain and distinguish the mechanisms in alignment evaluation: helpfulness, safety, robustness and trade-offs, including their limits.
2. Assess held-out preference accuracy, instruction adherence, general capability, refusal behavior and robustness with human review where necessary.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Produce before/after error analysis that includes at least one case of conflicting quality objectives.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m05.c05.md` and `../labs/ft.m05.c05/`.
