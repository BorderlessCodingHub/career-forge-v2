# Lab — CI Evaluation Pipelines and Release Gates

**Chapter:** `eval.m05.c02` | **Curriculum topic:** `EVAL-17`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("ci", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Pin dataset and evaluator versions, fail on schema errors, compare a candidate against thresholds and baseline regression limits, and block critical security failures independently. Store an artifact with scores, failures, cost and configuration. Ensure that CI returns a nonzero exit status on rejection.

## What the lab demonstrates

A candidate with high average score but a marked critical failure is rejected. A second candidate fails because ordinary test assertions did not pass. A clean candidate is marked eligible for review; the package does not automatically deploy anything.

**Boundary:** A quality threshold chosen after seeing results is not an independent gate. Flaky model-based grading can make CI nondeterministic; use repeats, bounded time and calibrated judges. Pipeline secrets must never appear in logs or artifacts.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
