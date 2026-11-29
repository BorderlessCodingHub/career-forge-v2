# Lab — Online Quality Monitoring, Drift and Feedback Sampling

**Chapter:** `eval.m05.c03` | **Curriculum topic:** `EVAL-18`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("monitor", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Define eligible traffic, sampling policy, safe captured fields, segment keys and review queues. Aggregate a judged numerator and denominator per segment. Keep unjudged observations visible. Compare changes after controlling for traffic mix where possible, and link anomalies to offline reproductions.

## What the lab demonstrates

The ordinary segment has two judged successes, while the critical segment has one judged failure and one unjudged observation. A global success rate would hide the critical regression and obscure missing labels. The lab reports each segment separately.

**Boundary:** Sampling based only on user complaints overrepresents failures; random sampling may underrepresent rare high-impact events. A fall in quality could reflect changed traffic or reference policy, not a model regression.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
