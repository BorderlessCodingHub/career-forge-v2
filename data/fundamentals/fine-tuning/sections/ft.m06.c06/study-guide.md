# Study Guide — Extension: Multimodal Fine-Tuning and Data/Compute Boundaries

**Chapter:** `ft.m06.c06` · **Level:** intermediate · **Priority:** extension

## Four outcomes

1. Explain and distinguish the mechanisms in extension: multimodal fine-tuning and data/compute boundaries, including their limits.
2. Outline multimodal dataset structures, processor compatibility, labeling rights, evaluation gaps and increased hardware needs.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

## Three short sessions

1. **Concept & architecture (15–20 min):** Read Session 1, then answer its retrieval check in your own words.
2. **Computation & lab (15–20 min):** Read Session 2, execute the chapter-specific `core.py`, then annotate one negative test.
3. **Evaluation & decision (15–20 min):** Read Session 3, complete the ADR and identify one production blocker.

**Evidence of learning:** Write a design review for a synthetic multimodal adaptation experiment without requiring a large GPU.

**Core limitation:** offline calculation is not a live pretrained-model training/validation result. Optional GPU work is separate, gated by dataset/model rights.

See `../chapters/ft.m06.c06.md` and `../labs/ft.m06.c06/`.
