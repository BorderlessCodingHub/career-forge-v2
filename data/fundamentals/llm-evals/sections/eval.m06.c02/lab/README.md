# Lab — A/B Tests, Canary Releases and Causal Claims

**Chapter:** `eval.m06.c02` | **Curriculum topic:** `EVAL-22`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("ab", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Define the randomization unit, eligibility, sticky assignment, outcomes and guardrails. Pin a deterministic assignment mechanism for reproducibility and test for imbalances or inconsistent exposure. Specify what triggers rollback before traffic is exposed. Do not alter experiments midstream without recording it.

## What the lab demonstrates

A toy hash assigns six synthetic user IDs to two arms and returns their observed allocation fraction. One user record is marked as a guardrail breach. This calculation does not send traffic, estimate treatment effects, or demonstrate randomization fairness; the sample is too small.

**Boundary:** Correlated users, changes to user mix, and sample ratio mismatch can invalidate naive comparisons. A canary observed to improve after a rollout is not automatically proof the rollout caused the improvement. Hidden assignment changes contaminate attribution.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
