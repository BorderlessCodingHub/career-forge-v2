# Lab — Operational Signals: Latency, Tokens, Failures and Cost

**Chapter:** `eval.m04.c02` | **Curriculum topic:** `EVAL-14`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("ops", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Collect request duration in milliseconds, error status, prompt and completion tokens, and provider billing metadata when available. Choose a clearly defined percentile method and display sample size. Price estimates require a versioned rate table; unknown usage must be marked unknown rather than silently treated as zero.

## What the lab demonstrates

A three-request sample has durations 100, 250 and 500 ms. Nearest-rank p95 is 500 ms, but the estimate is not stable with three observations. One token count is absent. The report can calculate partial cost from known tokens, yet must leave total cost unknown.

**Boundary:** Provider-estimated token counts and actual billing can differ. Cached input and model-specific pricing complicate totals. A clean HTTP success metric can coexist with an incorrect response; operational metrics do not measure correctness.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
