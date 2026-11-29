# Lab — Why Evaluate LLM Applications?

**Chapter:** `eval.m01.c01` | **Curriculum topic:** `EVAL-01`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("overview", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Start from a concrete user journey: input, expected authorized behavior, evidence, and failure cost. Create one positive example and a contrasting negative or unanswerable example. Freeze both before changing the application. Run the baseline and proposed version with the same policy, dataset and evaluation function. Record regressions individually instead of reporting just a headline aggregate.

## What the lab demonstrates

A technical-documentation assistant answers escalation questions, routes incidents, and extracts ticket priority. A fluent response does not prove it used the right runbook. A syntactically valid JSON object can still contain the wrong priority. The fixture gives a small apparent success rate but includes a critical restricted-source error. Its release policy blocks that error, even if routine requests pass.

**Boundary:** Be wary of test sets made entirely from developer demos, unknown ground truths, and metrics that use only output format. A passing offline exact-match check cannot verify access-control enforcement: that needs server-side permission integration tests. An unjudged example must remain visibly unjudged, not silently count as correct or incorrect.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
