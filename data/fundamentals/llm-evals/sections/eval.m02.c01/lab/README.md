# Lab — Golden Datasets, Reference Answers and Human Labels

**Chapter:** `eval.m02.c01` | **Curriculum topic:** `EVAL-05`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("golden", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

For every case, store an ID, task, input, reference or rubric, split, slice, source scope, annotator and review status. Reject examples with unresolved references from the scored set. Keep raw candidate cases in quarantine until reviewed, and document revisions whenever source-of-truth policy changes.

## What the lab demonstrates

One runbook question has a reviewed expected answer and a v3 source citation. A second proposed case relies on an unapproved future plan and must remain a candidate, not a golden answer. A third record has an annotator ID but no reference; it should not silently count toward a denominator.

**Boundary:** Do not treat an automatically generated label as ground truth because it is stored in the same file as the input. Avoid mixing training examples, tuning examples and final holdout examples. Private data requires a documented legal or consent basis before curation.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
