# Lab — Deterministic Evaluators and Contract Tests

**Chapter:** `eval.m03.c01` | **Curriculum topic:** `EVAL-03; EVAL-10`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("deterministic", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Define valid fields and types. Parse output safely, reject extra or missing fields, validate target values against reviewed references, and return a machine-readable failure reason. Keep parse failure distinct from a correct-schema but wrong-value failure. Test boundary cases and mismatched IDs.

## What the lab demonstrates

An incident extractor returns JSON with ticket INC-7 and priority P1: it passes. Another returns valid JSON but uses priority P3 instead of reviewed P2: its values fail. A third response “INC-9 is P1” fails the JSON contract even though a person could read it.

**Boundary:** Exact-string checks can reject correct paraphrases. A permissive parser can accept unexpected keys and leak fields to downstream consumers. A boolean success flag without a reason code makes failures harder to triage.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
