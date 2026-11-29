---
id: rag.m03.c05
guide: production-rag
module: rag.m03
title: Root-Cause Analysis and Reproducible RAG Experiments
subtitle: Investigate evidence loss, compare paired runs, and separate plausible explanations from demonstrated causes
level: intermediate
kind: case-study
priority: core
estimated_read_minutes: 45
estimated_lab_minutes: 85
prerequisites:
- rag.m03.c03
- rag.m03.c04
recommended_background:
- rag.m03.c01
- rag.m03.c02
- rag.m02.c05
learning_objectives:
- Locate first observed evidence loss without claiming it proves root cause.
- Design a paired experiment with frozen datasets, configuration, and a falsifiable hypothesis.
- Analyze conflicting metrics, query-level regressions, and incomplete labels.
- Produce a traceable change decision explaining evidence, security constraints, and unresolved questions.
source_topics:
- RAG-13
- RAG-14
source_coverage: mixed-gap
verification_status: transcript-checked-primary-sources-reviewed-deterministic-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m03.c05/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m03.c05.zip
source_original_sha256: 13def08440d9b3e170279e903529b045a22469e28e06ef88249cdbc785dc219d
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m03.c05.md
---

# Root-Cause Analysis and Reproducible RAG Experiments

> **Engineering question:** Your RAG system seems better after a retrieval change. What actually changed, which examples improved or regressed, and what evidence would justify attributing the result to that change?

You are responsible for a technical documentation assistant. A developer asks, **“Which steps restore and verify the Atlas database connection?”** The assistant returns the first recovery action but omits verification. Someone suggests increasing `top_k`. Another developer wants a more advanced embedding model. A third proposes rewriting the prompt.

Each proposal could produce a better-looking demonstration. None is yet a diagnosis. You need to distinguish **where necessary evidence was lost**, **what intervention might preserve it**, and **whether a controlled comparison supports the intervention**. Even if the final answer improves, you need to know whether the improvement came from retrieval, context packing, generation variability, changed source documents, or a hidden configuration difference.

This chapter completes the first quality-analysis cycle of our Production RAG guide. Earlier chapters established a minimal RAG baseline, classified failure boundaries, curated relevance judgments, computed retrieval metrics, and audited grounding and citations. Now we turn those separate skills into a reproducible engineering investigation.

The mandatory laboratory is intentionally **offline and deterministic**. It uses an existing frozen, fictional technical-documentation corpus; a versioned nine-question evaluation release; manually authored baseline and candidate rankings; and ten curated pipeline traces. Its purpose is to teach experiment design, mathematical comparison, and invariant checking. It **does not implement competing rerankers, run an LLM, infer semantic truth, or prove causality**.

---

## 1. What you will be able to demonstrate

After the chapter, you should be able to:

1. Locate first observed evidence loss without claiming it proves root cause.
2. Design a paired experiment with frozen datasets, configuration, and a falsifiable hypothesis.
3. Analyze conflicting metrics, query-level regressions, and incomplete labels.
4. Produce a traceable change decision explaining evidence, security constraints, and unresolved questions.

**Required prerequisites:** M03/C03 — *Retrieval Metrics That Answer Different Questions* and M03/C04 — *Grounding, Citation Quality and Abstention*. **Recommended:** the earlier failure-mode diagnostic chapter, the relevance-judgment chapter, and the end-to-end baseline chapter. The lab includes its own copies of the necessary synthetic fixtures, so students do not need previous ZIPs installed.

**Deliverables:** one machine-readable experiment report for each split, a trace-triage summary, a hypothesis-and-decision memo, and passing automated tests.

### 1.1 Source boundaries

The supplied `Production-RAG.txt` course introduces the usual retrieval-to-generation flow near **2:06–8:22** and discusses five recurring symptoms around **1:33:25–1:34:38**: poor chunking, embedding mismatch, noisy retrieval, context overload, and unsupported model generation. These categories are useful as an introduction to failure analysis. The transcript does **not** provide a defensible controlled-experiment protocol, a representative benchmark of production systems, or evidence supporting its sweeping numerical statements about how often RAG systems fail. We do not adopt those percentages.

The procedures for fixed evaluation sets, explicit relevance judgments, paired runs, artifact tracking, and observable spans are **editorial extensions grounded in external primary technical sources**, including NIST's TREC methodology, MLflow experiment tracking, and OpenTelemetry tracing conventions. The examples and metrics in this chapter are original **synthetic educational fixtures**, not empirical findings about production RAG.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Three different questions engineers accidentally collapse → A paired comparison is more informative than two aggregate scores | ~17 min |
| 2 | Use traces to narrow the search, not to invent a cause → Turn the observations into a failure-investigation memo | ~15 min |
| 3 | Beyond a retrieval-only experiment → Summary | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Three different questions engineers accidentally collapse

> **Reading session 1/3 · ~17 min** — Three different questions engineers accidentally collapse. Focus on the examples and confirm the stated limitation before continuing.

When an assistant produces an incorrect answer, teams frequently ask, “Why did the model fail?” That question combines three tasks that require different evidence.

**Detection** asks whether an expected invariant was violated. For example, the relevant document was present in the corpus but absent from the top-two results. A labeled test case and recorded ranking can establish this.

**Localization** asks which observable boundary first lost the required evidence. If the document appears in the candidate list and disappears from the selected top-two, then the top-k selection is the earliest recorded loss. That is narrower and more actionable than saying “retrieval is broken.”

**Causal diagnosis** asks what mechanism made that boundary fail. Was the ranker poorly calibrated? Did the query tokenizer destroy an identifier? Did a filter silently exclude an authorized source? Did two versions of the index get mixed? These hypotheses require more information—and often a targeted intervention—to distinguish.

A deterministic trace can reliably tell you **what was recorded**. It cannot automatically reveal an unobserved cause. Treat that limitation as a feature of disciplined investigation, not a weakness to be hidden.

### 2.1 A concrete stage boundary

```text
Frozen question + curated evidence labels
                    |
                    v
SOURCE -> PARSE -> INDEX -> CANDIDATES -> RANKED TOP-K -> CONTEXT
   |        |        |         |             |             |
   +--------+--------+---------+-------------+-------------+
               record document IDs and versions
                                                          |
                                       authorized context only
                                                          v
                                                   GENERATION
                                                          |
                                                CLAIMS / CITATIONS
                                                          |
                                                   INDEPENDENT AUDIT
```

Consider `d06` (restoration instructions) and `d07` (verification instructions). Both are required to answer the Atlas connection question fully. A run that returns `d06` alone might rank a relevant item first and still leave the user without a complete procedure.

For that query, an experiment should not stop at “Did the top result match?” It should also ask whether **a complete minimal support set** reached the context. That is an application-specific contract: the actual evidence requirements come from the curated question and not from an LLM guess.

### 2.2 First observed loss is not a universal ordering of blame

Suppose an index contained an outdated chunk. A trace might show it in the candidates but not in the final context. The immediate loss appears at ranking or context packing, but index staleness may explain why the source was poorly represented in the first place. Multiple defects can coexist.

That means two outputs are necessary:

- **First recorded boundary:** a deterministic observation that can be checked against stage IDs.
- **Root-cause hypothesis:** an engineering explanation that requires further evidence and could be disproved.

Do not label the first one “proven root cause.” Similarly, a trace that passes every curated check is not proof of factual correctness, because the labels or extraction itself might be wrong.

## 3. Start with a falsifiable hypothesis

A poor experiment begins with a solution: “Enable the newest reranker and see if it feels better.” A better experiment begins with a claim that predicts observable behavior.

**Example hypothesis:** *For multi-evidence technical questions, a revised ranking policy will place the complete required evidence set within the first two context positions, without reducing the first-relevant-document rank on other query types.*

This statement is useful because it specifies the input slice (**multi-evidence technical questions**), intended intervention (**ranking policy**), target outcome (**complete evidence available within top two**), and possible unacceptable side effect (**ranking regressions elsewhere**).

A good investigation records the hypothesis **before** inspecting the candidate's results. Otherwise, it is easy to change success criteria after the fact. “We improved a different metric” is not sufficient when the agreed success criterion regressed.

An explicit hypothesis can be evaluated with a minimal experiment contract:

| Field | Example | Why it matters |
|---|---|---|
| Question | Do more questions retain the required evidence in top-2? | Defines the behavior under test |
| Intervention | Candidate ranking policy, one declared difference | Makes the test interpretable |
| Corpus | Frozen synthetic technical-docs snapshot | Prevents silent source changes |
| Dataset | Nine released questions, stable dev/test assignments | Keeps cases paired |
| Labels | Same graded qrels and required support groups | Prevents relabeling in favor of a run |
| Scope | Same authorized tenant and access policy | Prevents cross-scope contamination |
| Model/prompt | Fixed, or not used in retrieval-only comparison | Avoids a second intervention |
| Metrics | MRR@2 and complete support coverage; report regressions | Prevents cherry-picking |
| Release condition | No critical security failures; investigate important regressions | Separates score gains from readiness |

The **only declared change** in our lab is the name of a fictional ranking policy. The ranking outputs themselves were manually authored in an earlier exercise. Our comparison validates the shape of an experiment; it **does not demonstrate that a particular reranker caused a gain**. This distinction is an explicit learning objective.

## 4. Freeze your inputs or your comparison can lie

A before/after comparison is not controlled if the source collection changed between runs. Imagine that the first run used an outdated troubleshooting manual and the second used a newly added recovery runbook. The second run might succeed without any retrieval improvement.

You should treat the following as first-class versioned artifacts:

**Corpus snapshot.** Record immutable source identities and the exact content versions considered by the retriever. Stable document IDs alone are insufficient if their content changes while a test runs.

**Index configuration.** Record parser version, chunking configuration, embedding/encoder identity, index build or revision, metadata filters, and ranking parameters. For a real ANN index, relevant search settings and nondeterminism may matter.

**Evaluation release.** Store query text, split, expected answerability, relevant document IDs, relevance grades, support groups, and the annotation-policy version. Do not silently change labels when a model's outputs are inconvenient.

**Runtime.** Record model version, prompt template version, decoding settings, seeds when supported, dependencies, code commit, and relevant service configuration. A seed does not guarantee deterministic inference across all providers and hardware.

**Authorization and context policy.** Use a trusted principal to derive access permissions and freeze the allowed scope. Do not accept a tenant supplied by the user as an authorization authority. Measure only over a permitted evaluation corpus.

**Metrics specification.** Store `k`, relevance thresholds, definitions of no-answer behavior, treatment of unjudged documents, macro/micro averaging conventions, and the evaluator code version.

### 4.1 Fingerprints catch accidental drift, not malicious tampering

The laboratory computes SHA-256 identifiers over canonical JSON structures and qrels bytes. A digest change signals that an input changed. This prevents accidental comparisons between different snapshots, assuming the manifest is obtained from a trusted source.

```python
from hashlib import sha256
import json

def fingerprint(payload):
    content = json.dumps(
        payload,
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False,
    ).encode("utf-8")
    return sha256(content).hexdigest()
```

The snippet matches the core idea in `rag_experiments/core.py`. **A hash is not a signature**, does not verify who created a judgment, does not attest that the source document is trustworthy, and does not solve access control. Its job in this exercise is reproducibility.

### 4.2 Pre-register the comparison

Before looking at outcomes, write down:

1. The candidate change and all settings that must remain constant.
2. The primary metric, secondary metrics, and regression guardrails.
3. The frozen query set and its split, including known limitations.
4. The minimum evidence for deciding to keep, reject, or investigate.
5. The procedure for reproducing every run and recovering its artifacts.

NIST's TREC program is a useful foundational reference because its shared tasks rely on consistent test documents, queries, relevance judgments, and repeatable evaluation. The benchmark methodology does not eliminate sampling bias, incomplete judgments, or distribution shift; it makes comparisons more inspectable. See [How To TREC](https://trec.nist.gov/howto.html) and [About TREC](https://trec.nist.gov/about.html).

## 5. A paired comparison is more informative than two aggregate scores

If the same released queries are evaluated with the same labels and protocol, each query has two outcomes: baseline and candidate. Analyze the **pair**, not only the overall mean.

For each answerable query `q`, let `RR_A(q)` be the reciprocal rank of the first relevant item for the baseline and `RR_B(q)` for the candidate. At cutoff `k`, the difference is:

\[
\Delta RR@k(q) = RR_B@k(q) - RR_A@k(q)
\]

A positive difference means the candidate placed an initial judged-relevant result closer to the top; a negative difference means a regression. The macro difference averages paired query contributions only where the calculation is defined by the judgment protocol.

But **MRR does not measure whether every required source is present**. On a multi-evidence question, you may recover one relevant document first and still omit a second document required for the answer. Hence the additional support-set measure:

\[
\operatorname{SupportComplete}@k(q)=
\begin{cases}
1 & \text{if some curated minimal support group is wholly in top-}k\\
0 & \text{otherwise}
\end{cases}
\]

This definition is deliberately query-dependent. It is stronger than “at least one relevant document appears,” but it is not a claim that a generated answer is grounded. The source judgments may also be incomplete or imperfect.

### 5.1 The Atlas example: a metric improves while another stays flat

In the synthetic **development** release, `q04` needs **both `d06` and `d07`**.

| Variant | Top-2 documents | First relevant rank | RR@2 | Complete support? |
|---|---|---:|---:|---|
| Baseline | `d06`, `d13` | 1 | 1.0 | No |
| Candidate | `d07`, `d06` | 1 | 1.0 | Yes |

The candidate made a meaningful improvement for this educational question, but MRR did not change. If the team evaluated only MRR, it would miss the improvement. If it evaluated only complete support, it might miss other regressions.

### 5.2 The employee-login example: a regression without losing recall

The `q02` question asks how employees sign into a portal. The necessary source is `d03`.

| Variant | Top-2 documents | First relevant rank | RR@2 |
|---|---|---:|---:|
| Baseline | `d03`, `d04` | 1 | 1.0 |
| Candidate | `d04`, `d03` | 2 | 0.5 |

Both runs still include the relevant document at top-2. **Known-positive capture remains complete**, yet the candidate has made the result harder to use and may have displaced more useful evidence in contexts where only one result is retained.

The outcome of this chapter's synthetic development evaluation is therefore **mixed**:

| Development metric (3 answerable cases) | Baseline | Candidate |
|---|---:|---:|
| Mean RR@2 across complete cases | 1.000 | 0.833 |
| Complete minimal support groups | 2/3 | 3/3 |
| Known query-level RR regressions | — | `q02` |

It would be inaccurate to say simply “candidate is better” or “candidate is worse.” One criterion improved; another regressed. Decide which criteria matter for the use case, then investigate the conflict.

### 5.3 The held-out split looks different

The **test** split of the same fictional exercise contains five answerable queries and one explicitly no-answer query. Its constructed rankings show a much larger candidate advantage:

| Test metric (5 answerable cases) | Baseline | Candidate |
|---|---:|---:|
| Mean RR@2 | 0.500 | 1.000 |
| Complete minimal support groups | 5/5 | 5/5 |
| No-answer test cases | 1 | 1 (not scored as a positive retrieval query) |

This **does not** overturn the development regression or establish superior production quality. The answers are synthetic, the rankings are hand-authored, there are only five positive test cases, and the test does not measure response accuracy, cost, latency, or authorization of a live system. Comparing dev and test after inspecting both is useful for teaching, but repeated tuning against a held-out test split would erode its status as an independent check.

### 5.4 What incomplete judgments do to the math

Chapter 02 distinguished three states: explicitly negative, relevant, and **unjudged**. An unjudged returned document must not silently become grade zero. In the inherited fixtures, `q09` includes an unjudged top-two item. Our metric library expresses strict Precision@2 as **undefined** for that query, with a mathematically possible lower/upper range.

An interval of possible values due to unknown judgments is **not a statistical confidence interval**. It expresses logical uncertainty under missing labels. Do not interpret it as an estimate of sampling error. Similarly, capturing all **known** relevant documents does not prove complete recall across a corpus with incomplete labels.

The NIST literature includes investigations of how judgments and assessment depth affect comparisons. See [Variations in Relevance Judgments and the Measurement of Retrieval Effectiveness](https://www.nist.gov/publications/variations-relevance-judgments-and-measurement-retrieval-effectiveness) and [A Comparison of Pooled and Sampled Relevance Judgments](https://www.nist.gov/publications/comparison-pooled-and-sampled-relevance-judgments).


> **Pause & retrieve:** What inputs must remain frozen in a paired retrieval experiment?

## 6. Use traces to narrow the search, not to invent a cause

> **Reading session 2/3 · ~15 min** — Use traces to narrow the search, not to invent a cause. Focus on the examples and confirm the stated limitation before continuing.

Metrics tell you **which cases to investigate**. Stage traces tell you **where to look**. They play complementary roles.

A useful evidence record may include source document IDs, content revisions, chunk IDs, index revision, candidate IDs, ranked IDs, context IDs, exact prompt version, response ID, and claim-to-citation annotations. Production systems need to minimize sensitive content in logs; stable opaque IDs and carefully controlled excerpts are usually preferable to indiscriminate recording of full prompts and customer documents.

Our offline lab includes ten curated stage traces. Each one contains a `required` evidence ID list, stage-by-stage document lists, and separately supplied claim/citation labels. The diagnostic function checks known IDs, validates that a stage cannot output an impossible document, then reports the first stage where the required evidence is absent.

| Trace | First recorded boundary | Intended interpretation |
|---|---|---|
| `s01` | `corpus` | Required source missing from acquired snapshot |
| `s02` | `parsed` | Text absent after parsing |
| `s03` | `indexed` | Parsed source missing from index |
| `s04` | `candidates` | Indexed source not retrieved |
| `s05` | `ranked` | Relevant candidate excluded by top-k |
| `s06` | `context` | Ranked source omitted during packing |
| `s07` | `generation` | Curated answer label says unsupported |
| `s08` | `attribution` | Curated answer supported, citation invalid |
| `s09` | No observed violation | Checks pass; truth is not established |
| `s10` | `authorization` | Security violation; independent blocking concern |

The **authorization** case is independent of the ranking comparison. It illustrates a production release blocker, but it is *not evidence that either fictional reranking variant introduced an authorization bug*. Do not incorrectly attribute failures across separate datasets.

### 6.1 An investigator's question chain

When you investigate a report, ask in order:

**Did we ask the same question?** Normalized text, user intent, locale, query rewriting, and principal context can change the result. Capture the original question and any rewritten retrieval query separately.

**Was the right source eligible?** A source missing from the approved corpus or excluded by a justified authorization policy cannot be rescued by a better reranker. If a user is not authorized to view a document, its absence is not a retrieval defect.

**Was the relevant passage actually indexed?** An ingestion success event is weaker than proving the answer-bearing passage survived extraction and chunking and reached the index version used by the query.

**Did the retriever consider it?** Candidate recall is different from rank within the final context window. Increasing `top_k` changes both cost and noise and may not solve a representation mismatch.

**Did the generator receive it?** Compare the candidate set, selected ranks and actual packed context. Budget truncation and template formatting can lose evidence after successful retrieval.

**Was the response supported?** Do not infer answer correctness from document IDs, text similarity or a working citation link. You need answer-level evidence judgments under a defined policy.

**Were there competing changes?** If index data, embedding model, prompt, retrieval policy and answer threshold changed together, you cannot attribute the outcome to any one of them from a simple before/after comparison.

## 7. Run the reproducible laboratory

The mandatory project ships with the Chapter 02/03 synthetic evaluation release embedded directly in its own folder. No external API, vector database, GPU, model download, or package installation is required.

**Requirements:** Python 3.10+, standard library.

From the extracted lab directory:

```bash
python run_lab.py --split dev
python run_lab.py --split test
python run_lab.py --split dev --json --output experiment-dev.json
python run_lab.py --split test --json --output experiment-test.json
python -m unittest discover -s tests -v
```

The lab computes an experiment identifier from a manifest containing hashes of the release, corpus, qrels, run lists, declared comparison settings, diagnostic fixtures and evaluation split. Re-running the same fixtures should produce exactly the same JSON and ID. A change to an input should produce a changed fingerprint or a validation failure, not a silently comparable experiment.

The mandatory lab performs four actions:

1. **Validate the evaluation contract.** Refuse mismatched versions, tampered document text, inconsistent qrels, unknown document IDs, duplicated ranking items, or queries missing from a run.
2. **Validate the comparison.** Confirm that corpus version, released dataset, `top_k`, relevance threshold, prompt/version placeholders and scope remain fixed; the only declared change is `ranking_policy`.
3. **Compute paired outcomes.** Reuse the rigorously tested earlier metric implementation to compute MRR, known-positive capture, full support-set coverage, no-answer separation, and query-level differences.
4. **Triage curated failure traces.** Locate the first observed boundary, flag access violations independently, and document why this does not prove a causal mechanism.

The code separates the metrics library (`rag_metrics/core.py`) from the new experiment and triage layer (`rag_experiments/core.py`). This reflects an important design decision: **metrics should remain stable while an experiment protocol evolves**. The earlier 86 metric tests are carried forward as regression tests; the rest test the new contracts.

### 7.1 A single-variable guard in code

The actual core validates that both config objects define exactly the same fields and then checks that the only differing field is the declared intervention:

```python
changed = [field for field in baseline_settings
           if baseline_settings[field] != candidate_settings[field]]

if changed != ["ranking_policy"]:
    raise ContractError(
        "Experiment changes must be limited to the declared ranking policy"
    )
```

This snippet is a pedagogical simplification of the exact error message. The full implementation also checks that both runs agree with the evaluation release and the requested metric protocol. It **rejects the experiment before producing a score** if a prompt change or different top-k slips in.

That guard is necessary but not sufficient. Since the outputs are manually authored, it only verifies the **declared metadata**, not that the stated algorithm actually generated each ranking. In a real implementation you would run the competing algorithms yourself, record their code/configuration hashes, and verify trace lineage.

### 7.2 How to read the report

The generated JSON includes:

- `experiment_id`: a deterministic identifier for the frozen report inputs.
- `hypothesis`: the behavioral claim being investigated.
- `invariants`: fixed settings and the one declared difference.
- `manifest`: hashes of corpus, release, qrels, rankings, configs and traces.
- `summary`: per-split aggregates, support completion, regressions, and no-answer count.
- `paired_cases`: individual query differences and uncertainty indicators.
- `failure_diagnostics`: first-observed boundaries for the ten curated traces.
- `release_decision`: a decision and explicit limitations.

Do not hide difficult rows in the summary. `q02` is a regression worth investigating even when aggregate test metrics look excellent. `q04` is an improvement that an MRR-only dashboard would miss. `q06` is a no-answer case that requires a different downstream evaluation. The independent authorization fixture must not be mistakenly presented as a candidate-specific incident.

### 7.3 Intentionally break the experiment

A useful training harness does not only succeed with good inputs; it must fail safely with bad inputs.

- Change the candidate prompt version in `fixtures/config-candidate.json`. The run should be rejected for changing more than one setting.
- Modify text in `fixtures/corpus-snapshot.json` without recomputing the controlled release. The snapshot consistency check should fail.
- Duplicate a document ID in a ranked list. Validation should reject the run.
- Add a source to a trace's `context` that is absent from `ranked`. The trace contract should reject the impossible lineage.
- Replace a curated claim label with an unknown string. The diagnostic should reject the malformed annotation.

Revert each edit before continuing. A script that blindly computes a metric on inconsistent inputs is not a reproducible evaluation system.

## 8. Turn the observations into a failure-investigation memo

Imagine your team has proposed changing its ranking policy to recover more multi-document evidence. A useful memo should include the following structure.

**Incident and hypothesis.** `q04` was answerable from two documents. The baseline top-two included only one required document; a ranking-focused intervention was proposed.

**Scope and controls.** Fixed corpus snapshot, 9 released synthetic queries, identical qrels, fixed evaluation split, cutoff 2, same version and access scope. The only declared difference in the exercise is the ranking policy label; **the rank lists were not generated by that policy**.

**Observations.** On development, support completion improves from 2/3 to 3/3, but mean RR@2 decreases from 1.0 to approximately 0.833 because `q02` regresses. On test, the manually constructed candidate rankings show RR@2 improving from 0.5 to 1.0 on the five answerable cases. A no-answer case is not covered by the positive retrieval metric.

**Interpretation.** The candidate's constructed ordering demonstrates the *possibility* of trading first-hit rank for more complete evidence. We have not measured an actual algorithm. The synthetic evaluation set is too small for a production decision. The independent authorization trace illustrates what would block release if observed in an actual system, but cannot be blamed on a specific variant.

**Decision.** **Hold for validation.** Run real paired retrieval experiments, evaluate each query type, inspect answer support after generation, verify access controls, and track latency/cost. Do not ship because a synthetic mean increased.

**Next falsification test.** If a working reranker is the proposed mechanism, run it against the same frozen candidate lists or corpus and ask whether the predicted support-set improvement materializes without a `q02`-like regression on a sufficiently representative, newly held-out set. If not, revise the mechanism hypothesis rather than endlessly changing prompts.

### 8.1 A useful causal ladder

Not all investigations support the same conclusion. This ladder prevents overclaiming:

1. **Observed association:** two runs have different outcomes. This tells you *what changed in the recorded outputs*, not why.
2. **Controlled offline intervention:** one implemented component changes while frozen inputs and other controls remain fixed. This gives stronger evidence that the component influenced results in that environment.
3. **Repeated, representative validation:** the effect persists across different queries, strata, random seeds when applicable, and independent evaluations; uncertainty is reported.
4. **Operational validation:** a staged rollout shows acceptable quality, safety, latency, and cost for the intended environment, with monitoring and rollback.

Our lab sits at level **one** plus **protocol validation**. Its config metadata illustrates level two, but no actual changed reranker is executed. It would be misleading to label the output an A/B test or a causal effect estimate.


> **Pause & retrieve:** Why is the earliest observed loss not necessarily the causal mechanism?

## 9. Beyond a retrieval-only experiment

> **Reading session 3/3 · ~15 min** — Beyond a retrieval-only experiment. Focus on the examples and confirm the stated limitation before continuing.

When an organization is ready to evaluate a full RAG application, retrieval metrics become just one dimension.

**Answer quality.** Evaluate claim support, answer completeness, citation attribution, and unnecessary abstention with explicit rubrics. An improvement in the retrieved document order may still be offset by worse generation behavior or insufficient context.

**Query and user slices.** Report different query types separately—exact identifier, paraphrase, multi-evidence, policy, ambiguous question, negative query. A system that excels at one category may regress on another. Avoid revealing sensitive or identifying query content in reports.

**Performance.** Record distributional latency (including tail latency), model and embedding calls, reranker latency, index or remote API costs, and context length. A quality gain may not justify an extreme increase in operating cost.

**Repetition.** If a model or service is nondeterministic, run the same query multiple times and report variability. A single lucky generation is not a stable improvement. For paired evaluations, keep comparisons aligned by query and be explicit about the unit of independence.

**Safety.** Treat authorization leakage, prompt injection, inappropriate source access, and unsupported high-impact answers as separate blocking risks. They must not be averaged away by high mean retrieval scores.

**Lifecycle.** Changes to documents, policies, model versions, or retrieval code can invalidate old baselines. Record a new evaluation release rather than silently merging incompatible runs. Establish rollback conditions and a reproducible path back to the prior configuration.

### 9.1 Experiment-tracking tools are conveniences, not a substitute for definitions

Tracking a run can be implemented in local JSON, CI artifacts, or a dedicated service. The [MLflow Tracking documentation](https://mlflow.org/docs/latest/tracking/) describes logging runs, parameters, metrics, code versions and artifacts. [LangSmith evaluation documentation](https://docs.langchain.com/langsmith/evaluation-types) covers datasets, offline evaluation and experiment-level comparisons. These systems make lineage easier to manage, but they cannot make unreliable labels or confounded comparisons reliable.

Likewise, [OpenTelemetry's trace semantic conventions](https://opentelemetry.io/docs/specs/semconv/general/trace/) describe how spans and attributes represent operations. In a production RAG system, you can attach sanitized stage names, versions, durations and IDs to spans. Avoid storing full private documents, API keys or sensitive prompts in unrestricted telemetry. Logging the wrong evidence safely is still the wrong evidence; observability supports investigation, not automatic correctness.

### 9.2 Suggested production investigation workflow

```text
Incident report / failing evaluation case
                 |
                 v
Check authorization + source snapshot
                 |
                 v
Reproduce the same input and run configuration
                 |
                 v
Inspect stage-by-stage evidence lineage
                 |
                 v
Write competing, falsifiable hypotheses
                 |
                 v
Choose ONE narrow intervention
                 |
                 v
Run paired baseline/candidate evaluation
                 |
                 v
Review query-level deltas and risk guardrails
                 |
                 v
Keep / Reject / Investigate, with recorded rationale
```

The workflow deliberately separates a quick local replay from a release decision. Reproduction establishes that you can observe a failure again. A controlled intervention helps evaluate a proposed mechanism. Neither removes the need to consider users and workloads the small test set does not cover.

## 10. Engineering trade-offs

| Decision | Simpler approach | More advanced approach | Failure to watch |
|---|---|---|---|
| Dataset | Small, hand-reviewed, fixed questions | Stratified and periodically refreshed evaluation releases | Test set stops representing users |
| Labels | Curated qrels and support sets | Expert adjudication, pooled judgments, calibrated judges | Unjudged silently treated as wrong |
| Experiment storage | Canonical JSON + digests | Dedicated tracking service + retained artifacts | Metrics detached from exact inputs |
| Diagnosis | Deterministic evidence lineage | Traces with stage timings, versions and error metadata | Logs omit crucial boundary, or expose private data |
| Change isolation | One component changed per experiment | Factorial or staged experiments designed to estimate interactions | Hidden simultaneous changes |
| Quality decision | Inspect key examples and explicit guardrails | Distributional, risk-weighted, repeated evaluation | Single mean masks failures |
| Rollout | No rollout from educational data | Canary/staged rollout with rollback | Mistaking offline success for operational safety |

There is no universal best tool or metric. Match the depth of the experiment to the impact of the decision and the quality of available evidence. For a small educational exercise, clear fixtures and good invariants are more important than a complex observability platform.

## 11. Exercises and knowledge checks

### Exercise 1 — Write an incident investigation

Use `q04` and `s05` as separate teaching examples. Write a one-page report containing the question, required sources, first observed evidence loss, proposed change, frozen controls, expected observation and alternative explanations.

**Pass criteria:** You explicitly distinguish a *recorded top-k loss* from a *confirmed ranker defect*, and do not claim that the trace and ranking fixture came from the same actual production incident.

### Exercise 2 — Interpret mixed results

Using the saved `experiment-dev.json` and `experiment-test.json`, explain why candidate support completion improves on development while mean RR falls, and why the test improvement does not cancel the regression.

**Pass criteria:** Include the actual `q02` and `q04` per-query evidence, mention the small synthetic sample, and state which further evaluation would be needed before any rollout.

### Exercise 3 — Break the comparison guard

Change `prompt_version` in the candidate config or alter the frozen corpus text; run the lab again. Document the resulting error and explain why a system should reject these cases instead of producing a misleading score.

**Pass criteria:** You can reproduce a validation failure and restore the original fixture so the tests pass afterward.

### Exercise 4 — Design the real experiment

Replace the lab's fictional candidate rankings *on paper* with a plan to run an implemented reranker. Define the held-constant inputs, actual intervention, independent labels, metrics, gate conditions, permitted query scope, repetition plan and output artifacts. Include an independent answer-quality evaluation.

**Pass criteria:** The plan makes a testable prediction and separates retrieval gains, answer-level grounding, cost/latency and authorization. It does not claim causal proof from the synthetic report.

### Knowledge check

1. **Why is an experiment invalid if the corpus changes alongside the ranking policy?**  
   *Expected:* There are multiple competing explanations for any observed difference; you cannot isolate the ranking policy.
2. **Why can MRR@2 remain unchanged when answer completeness improves?**  
   *Expected:* MRR considers only the first relevant hit; a second required document can be added without changing the first-hit position.
3. **What does the first missing document ID in a trace prove?**  
   *Expected:* It localizes the earliest recorded loss under the recorded stage contract, not necessarily its root cause.
4. **What is wrong with reporting a retrieved but unjudged document as irrelevant?**  
   *Expected:* The evaluator has substituted an assumption for a missing label; scores may be biased or invalid.
5. **Can a higher retrieval score justify deploying a system with an authorization leak?**  
   *Expected:* No. Access control is an independent critical invariant and must not be averaged away.

## 12. Module 03 closing checklist

By completing this chapter, you can connect the entire quality-measurement module:

- **3.1:** Localize the first observable failure boundary.
- **3.2:** Build and audit a frozen set of questions and relevance judgments.
- **3.3:** Calculate metrics with correct denominators and missing-label semantics.
- **3.4:** Audit whether individual claims have sufficient authorized evidence and whether abstention is justified.
- **3.5:** Compare hypotheses and runs under explicit controls, record regressions, and write an evidence-based decision.

**Module exit artifact:** a complete, reproducible RAG evaluation investigation with a frozen dataset, metrics report, trace findings, explicit hypothesis, regression notes, and a release decision that acknowledges what remains unknown.

## 13. Summary

Reliable RAG engineering is not about making a demo look better. It is about changing a system deliberately and knowing what the evidence supports.

A successful investigator **starts with an explicit hypothesis**, **freezes the comparison**, **records stage-level evidence**, **analyzes paired query outcomes**, **checks safety separately**, and **writes a decision proportional to the strength of the experiment**. A metric gain can hide regressions; a correct citation can hide an unsupported claim; a trace can localize loss without proving cause; and a passing test suite can verify implementation contracts without establishing field performance.

This chapter's offline laboratory teaches those distinctions with reproducible numbers and deliberate limitations. In the next module, you will be ready to test more advanced retrieval techniques—hybrid search, fusion and reranking—against a measurable baseline instead of accepting complexity on faith.

### Further reading and source notes

**Original user-provided source (S3)**

- `Production-RAG.txt`, approximately 2:06–8:22 (retrieval-to-answer flow and provenance) and 1:33:25–1:34:38 (five symptom families). The source motivates diagnosis; it is not a verified source for universal failure rates or rigorous benchmark methods.

**Primary technical references (S1)**

- NIST, [How To TREC](https://trec.nist.gov/howto.html) — shared test collections and retrieval comparison.
- NIST, [About TREC](https://trec.nist.gov/about.html) — the role of documents, topics and assessments.
- NIST, [Variations in Relevance Judgments and the Measurement of Retrieval Effectiveness](https://www.nist.gov/publications/variations-relevance-judgments-and-measurement-retrieval-effectiveness) — judgment reliability and evaluation limits.
- MLflow, [Experiment Tracking](https://mlflow.org/docs/latest/tracking/) — experiment metadata, metrics, parameters and artifacts.
- OpenTelemetry, [Trace Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/general/trace/) — trace/span modeling and attributes.
- LangSmith, [Evaluation Types](https://docs.langchain.com/langsmith/evaluation-types) — offline datasets and experiment comparison.

**Internal course links**

- M03/C01 — *RAG Failure Modes and Error Boundaries*.
- M03/C02 — *Building Evaluation Questions and Relevance Judgments*.
- M03/C03 — *Retrieval Metrics That Answer Different Questions*.
- M03/C04 — *Grounding, Citation Quality and Abstention*.
- Next: M04/C01 — *Hybrid Search and Reciprocal Rank Fusion* (approved pilot).

---

*Editorial status: drafted and technically tested with synthetic, local fixtures; pedagogical review with students and a real reranker/LLM study remain pending. A successful lab does not imply production approval.*
