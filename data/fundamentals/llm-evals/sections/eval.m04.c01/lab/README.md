# Lab — Tracing Fundamentals: Traces, Spans and Context Propagation

**Chapter:** `eval.m04.c01` | **Curriculum topic:** `EVAL-13`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("trace", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Assign a trace ID at request entry, create spans for stages, propagate identity to children and record bounded timing and status fields. Check that child spans are within parent lifetime and share trace context, unless the system explicitly models asynchronous work. Link accepted documents and evaluation result IDs without logging raw sensitive prompts.

## What the lab demonstrates

An application request is a 500-ms root span. Retrieval occupies 40–150 ms and generation 180–480 ms. A different trace ID attached to a child span indicates a correlation failure. The fixture detects the mismatch without needing a collector or an actual OpenTelemetry SDK.

**Boundary:** A trace may omit uninstrumented code. Missing spans and sampled traces must not be read as proof a stage never ran. Logging every prompt and full retrieved document is a privacy risk; use identifiers and hashes when possible.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
