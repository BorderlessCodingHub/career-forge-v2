# Lab — Experiments: Baselines, Controlled Variants and Regressions

**Chapter:** `eval.m05.c01` | **Curriculum topic:** `EVAL-15`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("experiment", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Freeze the dataset, evaluator, prompt/source versions and execution settings. Capture outputs by case ID, compute signed deltas and list improvements and regressions. Rerun unexpected results. Treat changed code, documents and model settings as distinct experimental factors where possible.

## What the lab demonstrates

Four paired cases yield two improvements, one regression and one tie. The mean gain is +0.25, but case e2 became worse. A release review must inspect e2 before deciding whether the gain is acceptable.

**Boundary:** Different datasets, missing outputs or changed graders invalidate a clean paired comparison. Repeatedly tuning on the held-out set contaminates it. A positive delta does not prove a causal mechanism unless other relevant factors are controlled.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
