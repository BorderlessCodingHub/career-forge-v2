# Lab — Judge Calibration, Bias, Disagreement and Human Adjudication

**Chapter:** `eval.m03.c05` | **Curriculum topic:** `EVAL-12`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("calibration", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Collect blind human labels and judge outputs for the same cases. Compute observed agreement, label marginals and chance-corrected agreement. Swap candidate order and examine changed decisions. Review disagreements by slice and, when necessary, adjudicate with domain experts rather than forcing majority voting.

## What the lab demonstrates

Four synthetic binary judgments produce three matches between judge and human (75% observed agreement). Their marginals imply a chance agreement baseline; in the fixture, kappa is 0.5. One case changes its judge label when presentation order changes, exposing potential order sensitivity.

**Boundary:** A tiny four-case example cannot establish production judge reliability. Kappa is sensitive to prevalence, disagreement definitions and annotation quality. Human reviewers can disagree too, so create a documented resolution protocol.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
