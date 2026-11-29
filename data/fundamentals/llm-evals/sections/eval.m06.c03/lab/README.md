# Lab — Auditability, Evaluation Governance and Data Retention

**Chapter:** `eval.m06.c03` | **Curriculum topic:** `EVAL-24; EVAL-23`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("governance", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Store dataset digest, model/provider version, prompt version, judge rubric version, reviewers, decision timestamp, permitted retention and planned re-evaluation date. Require a complete audit record before marking a release review ready. Quarantine records with missing owners or impossible date ranges.

## What the lab demonstrates

One fictional release record includes owners, dataset hash, model version, judge version and valid review period; it is auditable. Another lacks an owner; a third lists expiry before approval. Neither should be accepted as a trustworthy signoff record.

**Boundary:** Over-retention increases privacy risk; over-aggressive deletion can harm incident reconstruction. An audit trail cannot retroactively prove a bad judgment was correct. Vendor retention and local law must be separately checked, not inferred from a teaching sample.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
