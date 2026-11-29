# Lab — Synthetic and Edge-Case Test Generation

**Chapter:** `eval.m02.c04` | **Curriculum topic:** `EVAL-07`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("synthetic", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Define a gap, create candidate examples, check that each case has a valid source/reference, and review whether wording preserves the intended constraint. Track accepted, rejected, and pending proposals. Keep generated examples out of the official score until their references and negative-case expectations are approved.

## What the lab demonstrates

A team generates five ticket-routing cases including ambiguous billing language and an account-security report. One generated case invents a nonexistent support policy and is rejected. Another uses realistic but fabricated personal details and must be rewritten as a non-identifying fixture.

**Boundary:** A generator can create examples that favor its own answer style. Reusing the same model to generate references and judge responses can compound bias. Synthetic success is not real-world generalization, and attempts to improve a score can accidentally erase the intended negative boundary.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
