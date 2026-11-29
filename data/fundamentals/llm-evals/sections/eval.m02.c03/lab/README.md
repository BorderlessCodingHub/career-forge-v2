# Lab — Leakage, Contamination and Split Integrity

**Chapter:** `eval.m02.c03` | **Curriculum topic:** `EVAL-06`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("leakage", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Normalize harmless formatting to locate exact cross-split duplicates. Audit semantic near-duplicates and source-family overlap with reviewer judgment. Separate development from held-out tests by topic, source version, customer group or time when appropriate. Freeze the final holdout and track every exposure.

## What the lab demonstrates

One development case asks how to rotate an API key and a holdout case repeats it with different capitalization and punctuation. A normalized exact-match audit flags the contamination. A harder near-duplicate may use synonyms and the same underlying runbook; the deterministic audit explicitly cannot prove absence of semantic leakage.

**Boundary:** An automated similarity threshold can falsely mark distinct questions as duplicates or miss paraphrases. Leaving a question on a public slide can contaminate a future model benchmark. Regenerating a holdout after seeing scores destroys the intended separation.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
