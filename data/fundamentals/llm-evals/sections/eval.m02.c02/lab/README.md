# Lab — Coverage, Sampling and Representative Test Sets

**Chapter:** `eval.m02.c02` | **Curriculum topic:** `EVAL-06; EVAL-08`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("sampling", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

List user intents, tenant categories, failure classes, languages, document types and criticality. Count examples by slice, identify empty cells, and decide whether proportions are empirical traffic estimates or chosen stress-test weights. Compare unweighted sample performance with a weighted estimate, clearly labeling assumptions and small sample limitations.

## What the lab demonstrates

A deliberately balanced fixture includes two ordinary questions that pass and two critical cases that fail. Raw pass rate is 50%. If ordinary cases are assumed to constitute 80% of traffic, the illustrative weighted rate becomes 80%. Neither estimate is reliable without larger representative samples; the critical failures remain visible.

**Boundary:** Do not publish a weighted score without the origin and uncertainty of the weights. Avoid selecting evaluation cases only from successful logs. Coverage gaps in languages or customer segments are invisible when the report shows only a global average.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
