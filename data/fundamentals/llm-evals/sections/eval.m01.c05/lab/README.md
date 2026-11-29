# Lab — Failure Taxonomy and Initial Evaluation Plan

**Chapter:** `eval.m01.c05` | **Curriculum topic:** `EVAL-04`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("taxonomy", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Instrument the path from request to answer with stage IDs and evidence. Mark where the expected source first disappeared, where a field became malformed, or where an unauthorized tool call was proposed. Form a causal hypothesis and design a controlled intervention—such as replacing retrieved context with a known correct passage—before claiming root cause.

## What the lab demonstrates

A response cites an obsolete policy. The trace shows the correct document was absent from top-k. The first loss is at retrieval, but underlying causes may include stale ingestion, inconsistent indexing, or a poorly formed query. Changing the model might not help. Another failure where the right context reaches generation is evaluated differently.

**Boundary:** Do not label every unsupported response a hallucination “caused by the LLM” without looking at context. Silent data corruption can originate in the parser. Traces with raw prompts can create privacy risks; diagnostic value does not justify unbounded collection.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
