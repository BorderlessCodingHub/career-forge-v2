# Lab — Incident Investigation, Dashboards and Release Decisions

**Chapter:** `eval.m05.c06` | **Curriculum topic:** `EVAL-20; EVAL-17`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("incident", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Record when the issue was first detected, which model/prompt/index version changed, the affected segments, trace IDs and quality indicators. Define a rollback condition and review owner. Capture the smallest safe evidence needed to reproduce a failure without retaining private prompts unnecessarily.

## What the lab demonstrates

One synthetic service segment falls below a quality threshold and triggers rollback review. Another has a critical policy failure even though aggregate quality remains high; it also triggers review. A healthy segment does not trigger the same action.

**Boundary:** A dashboard chart alone cannot show why the problem occurred. Prematurely fixing a prompt while the cause is a stale index can create further regressions. Emergency data collection still requires privacy controls.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
