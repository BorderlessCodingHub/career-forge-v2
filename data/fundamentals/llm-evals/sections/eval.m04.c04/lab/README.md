# Lab — Agent Trajectories and Tool-Use Evaluation

**Chapter:** `eval.m04.c04` | **Curriculum topic:** `EVAL-16`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("trajectory", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Define an approved tool allowlist and argument schema, trace each action under a trusted tenant, enforce step budgets, and inspect whether the task was completed. Score trajectory rules separately from final-answer correctness. Use mocked tools to test unsafe proposals without executing external actions.

## What the lab demonstrates

A synthetic agent calls `search_docs` and `read_source` under the same tenant and finishes within three steps: it passes. Another tries to read a different tenant; a third calls a nonexistent destructive tool; a fourth exceeds its budget. All fail the trajectory contract regardless of their final text.

**Boundary:** Do not authorize a tool because the model requested it. Exact trajectory matching may reject legitimate alternative paths, so distinguish invariant constraints from preferred sequences. Logs of tool arguments can contain sensitive data and need minimization.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
