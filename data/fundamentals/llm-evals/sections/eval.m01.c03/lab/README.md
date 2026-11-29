# Lab — Offline Evaluation, Online Evaluation and Monitoring

**Chapter:** `eval.m01.c03` | **Curriculum topic:** `EVAL-02`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("offline_online", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

For each proposed signal, record when it runs, which inputs are available, whether a reviewed reference exists, and whether the result can block deployment. Frozen examples with references are offline tests. Privacy-reviewed sampled responses can receive reference-free online judgments or human review. Time series of latency and token usage belong to monitoring unless enriched with actual quality labels.

## What the lab demonstrates

A release candidate is tested on a versioned support-ticket dataset before deployment. After release, a small consent-appropriate sample of tickets is scored for routing plausibility while aggregate errors and p95 latency are monitored. A drift alert from live output volume is a lead for investigation, not proof that the model became less correct.

**Boundary:** Online samples are selected, sometimes biased, and may lack ground truth. Feedback and clicks can be useful but are not equivalent to reviewed labels. Offline suites can miss distribution shift. Monitoring a successful HTTP 200 cannot tell whether a response was hallucinated.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
