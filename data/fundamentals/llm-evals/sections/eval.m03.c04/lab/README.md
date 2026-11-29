# Lab — LLM-as-a-Judge: Criteria, Scales and Pairwise Comparison

**Chapter:** `eval.m03.c04` | **Curriculum topic:** `EVAL-11`

No model inference, API calls, network, external identity provider, GPU, or paid services are used. Every example and label is a fictional teaching fixture.

## Run

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

`fixtures/cases.json` is the frozen dataset. `labkit.py` contains only this chapter’s executable evaluator under `run_topic("judge", fixture)`. The report saved to `results/report.json` is deterministic. The tests exercise the expected result, input contract, reproducibility and negative schema cases.

## Actual mechanism

Write one criterion at a time, define the numeric scale and anchor examples, require a parseable response with score and reason, and distinguish reference-based from reference-free judgments. Randomize candidate order in pairwise tests and repeat judgments where instability matters. Compare a sample against trusted human annotations.

## What the lab demonstrates

A fictional judge output with score 4 and a reason fits the schema. An output scoring 7 on a 1–5 scale fails before interpreting its text. A score without a reason also fails the format gate. The lab checks these contracts on prerecorded strings; it does not make a model call.

**Boundary:** Presentation order and verbosity can influence model judgments. A detailed rationale may still justify a wrong score. Judge model changes, temperature settings and rubric revisions can change the measurement instrument itself.

## Exercises

1. Make a copy of `fixtures/cases.json`; change one field and predict which result will change. Do not rewrite the canonical fixture to force a pass.
2. Add a new legitimate case and a test whose expected result you can justify without reading the evaluator output.
3. Explain which production data, labels, infrastructure and independent reviewers would be required to generalize this demonstration.

## Security note

The fixture does not contain real secrets, user accounts or customer records. The presence of a permissions field, denial flag or security-related test does not constitute a real IAM or penetration test.
