# Lab — Tracing-Based Root-Cause Analysis for RAG

**Chapter:** `eval.m04.c03` | **Curriculum topic:** `EVAL-04; EVAL-13`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("diagnosis", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Start from a failing case with a known reference. Compare the indexed source snapshot, top-k hits, context sent to the model and generated claims. Inspect spans and failure flags in causal order. Change one controlled factor—such as replacing context with verified evidence—and rerun before assigning root cause.

## What the lab demonstrates

A trace for a missing document shows retrieval failed but generation ran. Another trace shows retrieval and context assembly succeeded while generation produced a wrong claim. In both cases, the fixture names the first observed failed stage and sets `root_cause_proven` to false.

**Boundary:** A missing gold document in top-k might be caused by ingestion, indexing, query wording or authorization. Correlation is not a controlled intervention. Sensitive traces must not be shared freely during incident debugging.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
