# Lab — Sample Size, Bootstrap Confidence Intervals and Uncertainty

**Chapter:** `eval.m06.c01` | **Curriculum topic:** `EVAL-21`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("bootstrap", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Run baseline and candidate on the same examples and compute one signed delta per case. Draw resamples of case indices with replacement using a pinned seed. Recalculate the mean delta for each resample. Use sorted resampled estimates to form a percentile interval and report method, sample size and limitations.

## What the lab demonstrates

Eight paired binary outcomes have a mean candidate improvement of +0.25. A seeded percentile bootstrap produces a broad interval that includes zero. That result does not establish a reliable positive population effect. The lab computes this without SciPy; production analysis can validate its assumptions and method against SciPy.

**Boundary:** Bootstrapping individual responses breaks pairing. Duplicated or correlated cases reduce effective sample size. Percentile intervals are approximate and can perform poorly with tiny or boundary-constrained samples. A narrow interval on a biased dataset is precisely estimated bias.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
