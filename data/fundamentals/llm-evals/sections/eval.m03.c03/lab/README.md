# Lab — Generated-Answer Quality: Accuracy, Faithfulness and Coverage

**Chapter:** `eval.m03.c03` | **Curriculum topic:** `EVAL-10`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("answer", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Atomize the answer into claims, preserve references and context separately, mark which claims are supported by the retrieved evidence, then compute independent pass/fail decisions. Unknown or disputed references should not be silently converted into failures. A source can be obsolete even when the model quotes it perfectly.

## What the lab demonstrates

The answer “A” may match the current policy, but if the model had no evidence for it, the response is correct and not faithful. The answer “B” may repeat an outdated runbook word for word, so it is faithful to that source but incorrect against the current reference. A response mentioning only A when the user asked for A and B is incomplete.

**Boundary:** A citation with a correct document ID does not prove support for each sentence. Context selection and authorization are separate from text matching. A grader that checks a response against its own generated reference is circular.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
