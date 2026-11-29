# Study Guide — RLHF, Reward Models and PPO: A Comparison to DPO

**Chapter:** `ft.m05.c04` · **Level:** intermediate · **Priority:** recommended

## Four outcomes

1. Explain and distinguish the mechanisms in rlhf, reward models and ppo: a comparison to dpo, including their limits.
2. Diagram SFT, reward model, preference signals and PPO at a conceptual level and discuss complexity, stability and oversight.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Compare DPO with reward-model RLHF for a bounded, hypothetical training task.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m05.c04.md` and `../labs/ft.m05.c04/`.
