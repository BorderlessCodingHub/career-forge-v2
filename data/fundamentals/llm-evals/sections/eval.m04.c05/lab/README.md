# Lab — Telemetry Hygiene: Redaction, Sampling and Observability Tools

**Chapter:** `eval.m04.c05` | **Curriculum topic:** `EVAL-13; EVAL-20`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("redaction", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Create an explicit allowlist of safe span attributes: trace ID, timing, status, policy decision and synthetic document IDs. Drop user prompts, API keys and customer emails by default. Add a retention period, access controls, sampling strategy, and audited export path. Test sanitized output structurally, not only with one regex.

## What the lab demonstrates

The fixture includes synthetic prompt text and a fake credential field alongside trace IDs and durations. The export contains only approved keys. This demonstrates an allowlist contract; it does not guarantee all possible leaks have been prevented in a real deployment.

**Boundary:** Regex-only redaction misses encoded, nested or unexpected keys. Sampling can remove the exact request needed for debugging, so report what was dropped. Cloud vendor collectors and databases may have their own retention settings.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
