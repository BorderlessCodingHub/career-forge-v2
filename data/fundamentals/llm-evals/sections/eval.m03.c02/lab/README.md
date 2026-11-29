# Lab — Retrieval Metrics: Precision@k, Recall@k, MRR and nDCG

**Chapter:** `eval.m03.c02` | **Curriculum topic:** `EVAL-09`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("ranking", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

For each query, freeze candidate ranking, qrels and k. Compute each metric using documented relevant thresholds. For nDCG, compute the discounted gain at observed ranks and divide by the ideal discounted gain for the same labels. Report the number of unjudged items and avoid treating all unjudged results as proven irrelevant.

## What the lab demonstrates

A ranking [a,b,c] has a highly relevant a, an unjudged b, and a partially relevant c. Precision@2 is 1/2 under the explicit judged-positive treatment, but recall depends on the set of known relevant documents. MRR equals 1 because a is at rank one. nDCG uses the grades 2 and 1, not merely a binary hit count.

**Boundary:** A higher MRR can coexist with worse recall of multiple required documents. nDCG is undefined when ideal gain is zero. An incomplete judgment pool can distort every metric; any implementation must label that limitation.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
