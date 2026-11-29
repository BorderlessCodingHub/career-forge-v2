# Lab — Task Contracts, Rubrics and Acceptance Criteria

**Chapter:** `eval.m01.c04` | **Curriculum topic:** `EVAL-03`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("contracts", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Write the user scenario and the allowed source. Identify positive and negative examples, required fields, citation rules, refusal conditions and acceptable alternatives. Assign a criterion owner and a dataset reviewer. Mark whether a checker is deterministic, model-assisted or human. State the action on failed checks: abstain, investigate, or reject a release.

## What the lab demonstrates

A technical Q&A assistant must answer only from approved, current runbooks. For an unanswerable question it returns a short abstention. Its rubric awards evidence completeness only when the cited records cover every required operational step. A sentence that sounds plausible but points to an unavailable revision fails regardless of fluency.

**Boundary:** “Answer helpfully” cannot be tested without elaboration. An unowned criterion drifts between reviewers. A complex weighted average can mask a binary must-not-leak requirement. Do not quietly change acceptance thresholds after seeing the candidate results.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
