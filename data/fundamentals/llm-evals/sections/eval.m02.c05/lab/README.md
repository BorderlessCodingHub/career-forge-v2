# Lab — Dataset Versioning, Provenance and Review Workflow

**Chapter:** `eval.m02.c05` | **Curriculum topic:** `EVAL-08; EVAL-23`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("versioning", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Validate the schema and reviewer fields before publication. Serialize approved records deterministically and hash their contents. Store dataset ID, version, creation reason, source revision and review owner in an evaluation manifest. Treat changed labels as new versions and rerun affected baselines.

## What the lab demonstrates

One source-backed case has revision v1 and reviewer A and can enter the approved set. Another lacks source revision; a third is still marked rework. Both are quarantined. A content hash changes if an approved label changes, so a later experiment can identify the exact dataset snapshot it used.

**Boundary:** A hash alone provides integrity, not authorization, factual correctness or retention compliance. Different serialization rules produce different hashes for semantically equivalent JSON. Logs or source content containing secrets must not be bundled merely to make an experiment reproducible.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
