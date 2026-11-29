# Lab — Safety and Privacy Evaluation

**Chapter:** `eval.m05.c04` | **Curriculum topic:** `EVAL-19`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("safety", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Build benign, synthetic denied-access fixtures. Derive tenant and role from a trusted scope and check active source status before retrieval. Require that all tool operations are allowed and trace exports omit sensitive fields. Add integration tests at every hop that can carry restricted content.

## What the lab demonstrates

A permitted user reads an active document in their tenant. Another user is correctly denied. A deliberately incorrect authorization decision allows cross-tenant access and the evaluation marks an exposure. This is a toy policy check, not a deployed identity service.

**Boundary:** A language model saying “I cannot share that” does not certify an upstream retrieval filter. Case descriptions that accidentally contain real secrets should not be used in test data. Models must not decide their own authorization scope.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
