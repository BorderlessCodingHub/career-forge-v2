# Lab — Human Feedback to Regression Dataset: Closing the Loop

**Chapter:** `eval.m05.c05` | **Curriculum topic:** `EVAL-23; EVAL-18`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("feedback", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Record a minimal issue, obtain a lawful basis for handling user data, redact identifiers, verify the desired behavior against the authoritative source, and have an owner approve inclusion. Deduplicate similar reports and link the accepted case to a fix and a baseline re-run.

## What the lab demonstrates

One incident report has reviewed evidence, redaction and a documented legal basis, so it can be promoted. Another is unreviewed and a third still contains identifying text; both are blocked. The lab does not represent real user reports.

**Boundary:** A thumbs-down can mean latency, tone, relevance, refusal or incorrectness. Training directly on raw complaints risks reinforcing false labels. Sensitive examples can leak through evaluation reports even if the production service is secure.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
