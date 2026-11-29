# Career Forge — LLM Evaluation & Observability (M01/C02)

**Chapter:** `eval.m01.c02` — Quality Dimensions: Correctness, Relevance, Faithfulness and Utility  
**Curriculum:** Foundations to Production, pedagogical v1.2  
**Runtime:** Python 3.10+; standard library only  
**External model, API key, GPU, downloads:** none

## Objective

Observe **four different scores** on the exact same synthetic cases and outputs. This is a deterministic teaching fixture, not a model benchmark and not a production quality or security evaluation.

The fixture deliberately demonstrates:

- **Faithful but incorrect:** `q02` reproduces a stale retrieved value (`90 days`), while independent reviewed truth is `30 days`.
- **Correct but ungrounded:** `q03` returns `Ava` with no retrieved evidence.
- **Correct but structurally incomplete:** `q04` supplies the verified recovery method without the requested runbook link tag.
- **Correct but wrong intent:** `q05` has the expected fact but an incorrect pre-annotated intent label.
- **Critical evidence problem repaired:** `q06` switches from an unsupported to a supported routing value.
- **Regression:** `q07` changes from a supported correct route to a wrong unsupported one.
- **Appropriate abstention:** `q12` initially fabricates an answer but the candidate abstains.
- **Missing label:** `q13` has no correctness ground truth and must not be treated as automatically wrong.

## Run

```bash
python3 run_experiment.py
python3 -m unittest discover -s tests -v
```

No third-party dependency or online service is required. The run writes `results/comparison.json` as the canonical fixed report.

Expected educational summary:

| Metric | Baseline | Candidate |
|---|---:|---:|
| Correctness | 8/12 | 10/12 |
| Relevance | 12/13 | 13/13 |
| Faithfulness | 9/13 | 9/13 |
| Utility | 10/13 | 13/13 |

The candidate is **eligible for further human review** under the tiny illustrative risk gate because it repairs the critical synthetic case; it is not approved for real deployment. It retains other failures and a regression on `q07`.

## Files

| File | Purpose |
|---|---|
| `fixtures/cases.json` | 13 fictionally authored requests, reviewed reference values, evidence facts, user-intent tags, required deliverables, risk classes |
| `fixtures/baseline.json` | Hand-authored structured outputs for the baseline, **not actual inference** |
| `fixtures/candidate.json` | Hand-authored structured outputs for the candidate, **not actual inference** |
| `quality_dimensions/evaluator.py` | Contract validators, four independent narrow proxies, per-case results and regression comparison |
| `run_experiment.py` | Reproducible CLI and JSON artifact writer |
| `results/comparison.json` | Recorded canonical summary and per-case results |
| `tests/test_evaluator.py` | Unit tests for schema, unknown labels, oracle independence, authorization-like fact boundaries, regressions, and calculations |

## Precisely what the code checks

- **Correctness:** exact structured `value` match against independent `gold_value`; unjudged cases score `null` and are excluded from this denominator.
- **Relevance:** exact equality of externally annotated intent tags. **Does not** infer intent from the natural-language answer.
- **Faithfulness:** one declared structured claim must match the answer value and one approved fact in the fixture. An `ABSTAIN` with zero claims passes this **restricted** support proxy. **Does not** extract natural-language claims, test contradiction, or verify a real citation.
- **Utility:** expected structured deliverable tags are present, with additional checks that declared abstention really says `ABSTAIN` and declared answer-value means an answer exists. **Does not** validate actual link destinations, completeness of real procedures, or user success.

The word `approved` refers only to **human-authored synthetic fixture content**. No enterprise permissions, identity provider, multi-tenant index, access-policy server, document version feed, semantic judge, or retrieval backend exists in this lab. Never trust model-produced annotations as if they came from an independent reviewer.

## Limitations and design caveats

1. The 13 cases and two sets of outputs are synthetic and created to expose contrasting failure types.
2. Scores measure exact matching and structural claims, not real-world language-model correctness or user satisfaction.
3. All facts and query intents were written into the fixture manually; the grader does not read the English question or infer its meaning.
4. There is no output-text claim extractor, real source citation checker, or independent semantic-judge validation.
5. A stale retrieved context can cause **high faithfulness but low correctness**. The evaluator makes this visible; it does not refresh external policies.
6. The small illustrative risk gate cannot authorize production release, and its `critical` tag is a hand-chosen severity classification, not a calibrated measure of real risk.
7. A candidate that improves average scores can still regress on important individual requests.
8. Human and model judges require calibration, agreement checks, sample-size planning and versioned rubric tests before relying on them.

## Exercises

1. Add a new case to all three fixture files. Choose one dimension to break while keeping another correct. Run the test suite and explain the denominator.
2. Fix `q07` without changing `q06`; compare the case-level regression list.
3. Add a new dimension requiring an independently checked authorized runbook URL. Explain why the existing `runbook_link` tag cannot establish that.
4. Propose how to replace the hand-written `claims` and `intent` fields with independently verified annotations and a calibrated semantic judge.

## Source alignment

- Supplied `Production-RAG.txt` around `[2:24:37–2:25:30]` differentiates evaluation, metrics and traces; earlier passages discuss confident errors.
- [Ragas metrics](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/) and [DeepEval faithfulness](https://deepeval.com/docs/metrics-faithfulness) distinguish answer-to-ground-truth matching from answer-to-context support.
- [LangSmith evaluation types](https://docs.langchain.com/langsmith/evaluation-types) discusses offline, online, and task-specific evaluation workflows.

**Do not interpret the above experiment as an empirical result from Ragas, DeepEval, LangSmith or an actual LLM.**
