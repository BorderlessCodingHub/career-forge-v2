# Lab — Aggregating Scores and Defining Quality Gates

**Chapter:** `eval.m03.c06` | **Curriculum topic:** `EVAL-11; EVAL-12`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("aggregation", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Report per-task and per-slice metrics, denominator sizes, unknown judgments and critical failures. Define a threshold before examining candidate results. Combine noncompensatory gates with transparent numeric summaries and a human approval step. Keep any unjudged population separate from the judged denominator.

## What the lab demonstrates

A candidate passes two of three labeled tests and fails one restricted-source check. Even if a scoring system raises the mean by adding easy cases, a critical veto still returns NO_GO. The fixture demonstrates that the veto is not “paid off” by ordinary successes.

**Boundary:** An arithmetic average across incomparable dimensions assumes equal meaning and comparable scales. Missing labels, favorable segment mix, and repeated easy examples distort the headline. Auto-deploying because a minimum threshold passes bypasses context and governance.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
