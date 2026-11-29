---
id: rag.m03.c03
guide: production-rag
module: rag.m03
title: Retrieval Metrics That Answer Different Questions
subtitle: Measure what retrieval found, where it ranked, and what you still do not know
level: intermediate
kind: implementation
priority: core
estimated_read_minutes: 38
estimated_lab_minutes: 60
prerequisites:
- rag.m03.c02
recommended_background:
- rag.m02.c02
- rag.m03.c01
learning_objectives:
- Calculate Precision@k, Recall@k, and MRR@k with explicit denominators and judgment rules.
- Explain why metrics can disagree about ranking quality and evidence completeness.
- Interpret unjudged results, multi-document requirements, and no-answer queries.
- Compare reproducible runs by query slice and regression, stating dataset limitations.
source_topics:
- RAG-14
source_coverage: gap
verification_status: source-gap-declared-primary-documents-reviewed-python-tests-passing
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m03.c03/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m03.c03.zip
source_original_sha256: 658a6b7f266aabcda421084fff953dab1ed1358260229dac7e39fdc2cb73c9c2
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m03.c03.md
---

# Retrieval Metrics That Answer Different Questions

> **Engineering question:** If two retrievers return the same relevant document, but one places it first and the other places it second, have they performed equally well?

Your RAG assistant has two candidate retrieval configurations. Both return the correct recovery runbook within the first two documents. A teammate concludes that they are equivalent: **Recall@2 is 100% in both cases**. Yet the version that puts the runbook first often gives the generator a much more favorable context ordering. Another teammate reports a higher Precision@2, but the evaluation file contains unreviewed documents that the score calculation silently treated as irrelevant.

Both evaluations risk misleading your team. The problem is not the arithmetic. It is that **different metrics answer different questions**, and every metric relies on assumptions about labels, ranking depth, relevant documents, and what should happen when nothing is relevant.

In the previous chapter, you built an audited synthetic query set, exported *qrels* (query-to-document relevance judgments), and deliberately kept unjudged documents separate from explicitly irrelevant ones. This chapter picks up those **same released qrels and the same frozen corpus**. You will calculate metrics by hand, implement them in Python, and compare two manually authored retrieval rankings. You will also learn when the correct metric result is **“not identifiable from the labels we have”** rather than a seductive decimal number.

**What this chapter does not claim.** The original *Production RAG* transcript motivates evaluating retrieval quality and inspecting traces, but does **not** substantively teach Recall@k, Precision@k, MRR, incomplete-judgment methodology, or standardized evaluation. The approved coverage matrix therefore marks `RAG-14` as a **source gap**. The definitions and evaluation design below are independently developed from the TREC/NIST and BEIR retrieval-evaluation literature. All laboratory documents, relevance judgments, and rankings are **fictional teaching fixtures**—not measured performance of a production retriever.

---

## 1. Learning outcomes and prerequisites

After completing this chapter, you can:

1. Calculate Precision@k, Recall@k, and MRR@k with explicit denominators and judgment rules.
2. Explain why metrics can disagree about ranking quality and evidence completeness.
3. Interpret unjudged results, multi-document requirements, and no-answer queries.
4. Compare reproducible runs by query slice and regression, stating dataset limitations.

**Required prerequisite:** `rag.m03.c02 — Building Evaluation Questions and Relevance Judgments`. That chapter provides the signed-off synthetic label release used here. Helpful prior chapters include `rag.m02.c02 — Semantic Search and Score Interpretation` and `rag.m03.c01 — RAG Failure Modes and Error Boundaries`.

**Deliverable:** run `metrics-report.json` and the CLI comparison; submit one worked calculation, a short regression analysis, a note about unjudged results, and a passing test suite. The mandatory lab uses Python 3.10+ and only the standard library; no API key, local LLM, vector database, GPU, or package installation is required.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | The evaluation contract comes before the metric → Three metrics, three distinct engineering questions | ~16 min |
| 2 | Worked experiment: baseline versus candidate → Interpretation: macro, micro, and sample size | ~15 min |
| 3 | Production engineering decisions → Summary and next chapter | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. The evaluation contract comes before the metric

> **Reading session 1/3 · ~16 min** — The evaluation contract comes before the metric. Focus on the examples and confirm the stated limitation before continuing.

Before evaluating a ranking, freeze four artifacts:

```text
Frozen corpus snapshot       -> documents, source IDs, corpus version, digest
Released evaluation dataset  -> questions, dev/test split, support groups
Qrels                        -> explicit query/document relevance judgments
Retriever run                -> ordered document IDs returned for each query
                                        |
                                        v
                             Metric definitions and report
```

The lab imports the `released-evalset.json` and `qrels.tsv` produced by Chapter 02, plus the exact document snapshot that those judgments refer to. It then evaluates two **hand-authored** ranked lists called `baseline` and `candidate`. They are constructed examples, not outputs from TF-IDF, BM25, a neural encoder, or a model API.

Our synthetic relevance rubric is:

| Grade | Meaning | Positive at threshold 2? |
|---|---|---|
| `0` | Explicitly judged not relevant | No |
| `1` | Related to the topic but insufficient to answer | No |
| `2` | Contains direct answer-bearing evidence | Yes |
| No row | Unjudged: relevance is unknown | **Unknown—not No** |

For the main analysis we use `relevant = grade >= 2`. The choice is not universal. A broader discovery task might classify grade 1 as relevant; an evidence-grounded technical assistant might require grade 2. **Always report the threshold.** Different thresholds change what counts as a hit and can change the ranking of retrievers.

A typical four-column qrels line is:

```text
q04 0 d06 2
```

Here `q04` is the query, the second field (`0`) is the conventional iteration column, `d06` is a document ID, and the final `2` is the relevance grade. **The iteration zero is not a relevance label.** If no row exists for `q04/d12`, then `d12` is unjudged for that query—not implicitly grade zero.

A retrieval *run* is different: it must preserve ordered results, since ranking metrics need document positions. The lab uses JSON arrays for simplicity. Standard TREC-style run files instead include query IDs, document IDs, ranks, scores, and run identifiers. In both cases, you must be able to join retrieval results to the same corpus and relevance judgments.

### 2.1 Why document IDs and snapshot identity matter

Suppose the run contains `d06` but the evaluation judgment for `d06` was created before its text was updated. Even if the document ID matches, the judgment may be stale. The lab checks a reproducible SHA-256 digest of the frozen document contents and rejects mismatched corpus versions. This is a **consistency control**, not proof that documents are trustworthy, accurate, or authorized for every user. A hash is not an authorization policy or digital signature.

If the ranking contains an unknown document, duplicate document ID, or a missing query, evaluation stops with an explicit error. Otherwise it is easy to manufacture an apparent “improvement” by silently dropping hard queries or mixing incompatible snapshots.

## 3. Precision@k: how much of the displayed set is relevant?

For a query \(q\), let \(L_q^{(k)}\) be the first \(k\) ranked documents. Let \(rel_q(d)\) be one if document \(d\) meets the chosen relevance threshold, and zero if **explicitly judged** nonrelevant.

\[
\mathrm{Precision@k}(q) = \frac{\sum_{d \in L_q^{(k)}} rel_q(d)}{k}
\]

Under the conventional fixed-cutoff definition, the denominator is the **requested cutoff** `k`, even when fewer than `k` documents were returned. For example, if the retriever returns one relevant result at `k=3`, P@3 is `1/3`, not `1.0`. Document that convention in your reporting contract because alternatives, such as dividing by returned count, measure something different.

Consider `q01`: “What input voltage does SQ-7742X require?” The labeled documents include `d01` (grade 2) and `d02` (grade 0).

```text
Baseline retrieval for q01, k=2:
rank 1: d02  grade 0 (wrong device)
rank 2: d01  grade 2 (correct device)
```

There is one relevant document in two returned positions:

\[
\mathrm{P@2}(q01) = \frac{1}{2}=0.50
\]

Now place `d01` first and `d02` second. Precision@2 remains **0.50**: both configurations use one of their two retrieval slots for an answer-bearing document. Precision@2 does not care **where inside those slots** the relevant document appears.

### 3.1 What if one of those results was never judged?

Imagine that a ranking for `q09` returns:

```text
rank 1: d10  grade 2
rank 2: d01  UNJUDGED for q09
```

You know that at least one of the two documents is relevant, but you do not know whether the second is relevant. Therefore the honest result is:

\[
\mathrm{P@2}(q09)\in[0.50,1.00]
\]

The implementation returns `precision_at_k = null` and a possible interval `[0.5, 1.0]`. It does **not** fill in the unknown document as grade 0. These interval endpoints are a diagnostic illustration of missing labels, not a statistical confidence interval; they assume only that an unjudged result could be relevant or not relevant.

For `k=3`, many more of our synthetic ranking positions are unjudged. Most queries therefore cannot receive an exact P@3 from this fixture. This is not a bug in the metric function. It is evidence that the **evaluation pool is too shallow** to support the report you hoped to produce.

## 4. Recall@k: how much of the known relevant evidence was found?

Recall asks a different question. Given a **complete set of relevant documents** \(R_q\) for query \(q\):

\[
\mathrm{Recall@k}(q) = \frac{|L_q^{(k)}\cap R_q|}{|R_q|}
\]

A high recall means the retriever found a large share of the relevant material by cutoff `k`. It does **not** say that the first relevant result appeared early in the list; nor does it guarantee the generator will use the evidence correctly.

For `q04`, the question asks for the steps that **restore and verify** the Atlas database connection. Two sources have direct evidence: `d06` and `d07`. The baseline ranking is:

```text
rank 1: d06  grade 2  (restore)
rank 2: d13  grade 1  (related, insufficient)
rank 3: d07  grade 2  (verify)
```

At `k=2`, exactly one of the two known relevant documents is present:

\[
\mathrm{Recall@2}(q04)=\frac{1}{2}=0.50
\]

At `k=3`, both are present, so Recall@3 over the two known positives is `1.0`. But note the phrase **over the known positives**. Our previous chapter established 29 explicit query/document labels across 117 possible in-scope pairs. Most pairs are unjudged. There could be other relevant documents outside the judged pool.

Therefore the program reports **`recall_of_judged_positives_at_k`**, rather than claiming exhaustive corpus Recall@k. Its denominator is the number of *labeled* positives. This quantity is useful for a teaching exercise and for comparing controlled, stable runs, but may be optimistically biased when judged positives are incomplete or the pool was constructed with an earlier retriever.

**Key distinction:** a finite upper/lower interval for the number of relevant documents *among returned and unjudged items* does not identify true collection-wide recall. Unknown relevant documents may exist anywhere in the unjudged corpus. To report exhaustive recall, you need stronger assumptions or a more complete labeling process; those assumptions must be stated.

### 4.1 Why Recall@k is not an answerability guarantee

For `q04`, both `d06` and `d07` are required together to answer properly. A single retrieved document makes Recall@2 equal `0.50` but still leaves the answer incomplete. We therefore track a second, separate diagnostic: **support-set completion**.

```text
q04 minimal sufficient support = {d06, d07}

Baseline top-2  = {d06, d13} -> support incomplete
Candidate top-2 = {d07, d06} -> support complete
```

If another valid pair could independently answer the question, support sets could be represented as alternatives—for example `[{A,B}, {C,D}]`, with completion whenever **any** full set is retrieved. This is not the same as basic document-level recall. In production, evidence may require multiple passages, and labels may need to be attached at chunk level rather than document level. Document-level metrics can hide that distinction.

## 5. MRR@k: how quickly does the first relevant result appear?

**Reciprocal rank** evaluates the position of the *first* relevant document. Its truncated per-query form is:

\[
\mathrm{RR@k}(q)=
\begin{cases}
1 / r_q & \text{if the first relevant rank } r_q \le k\\
0 & \text{if none is found by cutoff } k
\end{cases}
\]

For a collection of \(N\) eligible queries, Mean Reciprocal Rank is the arithmetic mean:

\[
\mathrm{MRR@k}=\frac{1}{N}\sum_{q=1}^{N}\mathrm{RR@k}(q)
\]

Here, **MRR** is an aggregate statistic; **RR** is the per-query contribution. The lab names its per-query field `mrr_at_k` for consistency with the report, but its value is mathematically **RR@k**. The output's macro `MRR@k` is their average.

On the `q01` baseline, the correct document is second:

\[
\mathrm{RR@2}_{baseline}(q01)=\frac{1}{2}=0.50
\]

On the candidate, the correct document is first:

\[
\mathrm{RR@2}_{candidate}(q01)=\frac{1}{1}=1.00
\]

Nothing changed about which relevant documents fit in the top two. So P@2 and judged-positive Recall@2 remain equal, while RR@2 doubles. **This is exactly the distinction MRR is designed to capture:** how early the first relevant item appears.

MRR has an important limitation. If a question requires several documents, MRR can be maximal (`1.0`) even when the other required document is absent. For `q04`, the baseline puts one relevant source at rank one, yielding RR@2 = `1.0`, but its support set is still incomplete. MRR is not a substitute for multi-evidence coverage.

### 5.1 Missing judgments can also make reciprocal rank uncertain

If rank one is **unjudged** and rank two is a known relevant document, the first relevant rank might be one or two. That means RR@2 lies between `0.5` and `1.0`. The lab returns an interval instead of a point estimate. By contrast, if rank one is definitely relevant, unjudged documents **after** it do not create uncertainty about the first relevant position; RR is exactly `1.0`.

This asymmetry is useful. Missing labels can obstruct a precision estimate without obstructing the first-hit ranking estimate for that same query. Report metric-specific sample sizes instead of pretending every metric evaluated the same number of fully judged cases.

## 6. Three metrics, three distinct engineering questions

| Metric | Main question | What it cannot establish |
|---|---|---|
| Precision@k | How many of the selected slots contain relevant material? | Whether the *first* result is correct; whether all necessary evidence was recovered |
| Recall@k | What share of relevant material appears by cutoff `k`? | Whether it ranks early; whether retrieval is exhaustive if qrels are incomplete |
| MRR@k | How early is the **first** relevant item? | Whether later results are relevant; whether all documents required for an answer are available |
| Support-set completion | Is at least one minimum sufficient evidence group present? | Whether the generator actually produces a supported answer |

**Choose based on the use case.** For an answer that needs one definitive error-code page, first-hit ranking matters. For a multi-document incident review, recall and evidence-set completion become more informative. For a context window that can hold only two passages, P@2 helps reveal how many slots are wasted on irrelevant content. No single metric establishes answer faithfulness.

Other retrieval measures exist. **nDCG** handles graded relevance and position discounts; **MAP** considers ranking quality across multiple relevant documents; **bpref** was developed to be more robust under incomplete judgments. Those concepts are valuable next steps, but they are not interchangeable with the three fundamentals. Do not add them to a dashboard merely because a library can calculate them.


> **Pause & retrieve:** How can two rankings share Recall@2 but differ in MRR@2?

## 7. Worked experiment: baseline versus candidate

> **Reading session 2/3 · ~15 min** — Worked experiment: baseline versus candidate. Focus on the examples and confirm the stated limitation before continuing.

The lab includes nine released queries from the previous chapter: five answerable cases in the held-out **test** split, three answerable cases in the **dev** split, and one no-answer test case. Both runs use the same frozen document snapshot, same 29 qrels labels, same grade threshold (`>=2`), and same cutoff (`k=2`). The ranked lists are manually constructed examples.

For the **five answerable test queries**, the output is:

| Metric, `k=2` | Baseline | Candidate | Interpretation |
|---|---:|---:|---|
| Macro P@2, judged top-2 only (`n=5`) | 0.500 | 0.500 | Both use one of two slots for a labeled positive |
| Mean capture of judged positives@2 (`n=5`) | 1.000 | 1.000 | Both find all *labeled* positives for these queries |
| Macro MRR@2 (`n=5`) | 0.500 | 1.000 | Candidate moves the relevant document to rank one |
| Complete minimal support groups (`n=5`) | 5/5 | 5/5 | Each test case needs one labeled document |

This comparison does **not** establish a production improvement. The dataset and rankings were designed to make a conceptual distinction visible. The sample is tiny; labels are synthetic; and five hand-authored queries cannot support claims about user populations, uncertainty, or statistical significance.

### 7.1 The dev split tells a different story

On the **three dev queries**, the candidate retrieves both documents needed for the multi-source question `q04` inside the top two. That increases judged-positive capture for that query from `0.50` to `1.00`, and changes support-set completion from `2/3` to `3/3` across the dev slice.

Yet another dev query, `q02`, regresses: its correct document moves from rank one to rank two, reducing reciprocal rank from `1.00` to `0.50`. The candidate therefore exhibits a **specific per-query regression**, even though another metric improves.

This is why a report should include a **query-level delta table**. A single macro average can conceal which tasks were harmed. Real engineering decisions should weigh regressions by their product importance, severity, and reproducibility; an average must not silently excuse damage to a critical use case.

### 7.2 Dev is for iteration; test is for a disciplined check

Use the dev set to inspect problems and tune parameters. Reserve a held-out test split for a decision checkpoint. Repeatedly optimizing against the test set effectively turns it into development data; that makes the apparent generalization less credible. For a production rollout, also validate a suitably representative fresh sample under the intended permissions and data conditions.

Never compare a dev result from one system with a test result from another as though they came from the same population. Likewise, do not mix grades, cutoffs, corpus snapshots, or query coverage without explicitly re-running the comparison under a common contract.

## 8. The special case: no answer exists in the frozen corpus

`q06` asks for a lunar launch plan absent from the reviewed synthetic corpus. Its Chapter 02 evaluation record is `no_answer_in_snapshot` with **explicit negative judgments for all thirteen documents in this particular snapshot**. It has zero known relevant documents.

The conventional recall formula divides by the number of relevant documents. Here the denominator is zero, so **Recall@k is undefined** for this case. Rather than silently setting it to `0` or `1`, the lab excludes this query from positive-query averages and reports it separately.

The retrieval run can still return two or three documents because a nearest-neighbor search may always return something. This does not prove that the full assistant answered incorrectly. The end-to-end assistant might still decline to answer after examining the context. **Abstention accuracy is a separate behavior** that needs an answer-level evaluation; that appears in `rag.m03.c04 — Grounding, Citation Quality and Abstention`.

This separation prevents a subtle reporting error: a retriever returning irrelevant passages is not identical to a generator making a factual claim based on those passages. Your metric sheet should reflect the boundary between retrieval quality and response behavior.

## 9. Judged versus unjudged: the most dangerous shortcut

The evaluation release contains only **29 judgments out of 117 possible query/document pairs** for the nine released queries. That level of incompleteness means there are many things the lab cannot know.

Consider the baseline's first two results for `q09`:

```text
d10 -> grade 2
 d01 -> unjudged
```

At `k=2`, the lab records:

- **Precision@2:** no exact point estimate; possible interval `[0.50, 1.00]`.
- **RR@2:** exactly `1.00`, because rank one is already explicitly relevant.
- **Capture of judged positives@2:** `1.00`, because the known positive `d10` was found.
- **Exhaustive recall:** unknown, because other corpus documents have not been completely judged.

All four statements can be true simultaneously. A single score labeled “retrieval accuracy” would destroy that nuance.

### 9.1 Strict-mode reporting and the limits of intervals

For its educational report, the lab uses two complementary approaches:

1. **Strict point estimates** for P@k when every retrieved document within the cutoff has an explicit qrels grade, and for RR@k when missing labels cannot alter the first relevant rank.
2. **Diagnostic bounds** when unknown labels could change the value. These bounds indicate what is logically possible based on currently observed labels; they are **not confidence intervals** or probabilistic estimates.

The average of strict point estimates includes only eligible cases with sufficient labels, and the report shows the sample size for each metric. Beware: if configurations retrieve different unjudged items, their strict-score subsets may differ, so comparing those conditional means can be biased. The correct response is to expand labeling or compare on a common, defensible subset—not to hide the missingness.

Research benchmarks often use pooling and may compute conventional estimates under assumptions about unjudged documents. That can be reasonable when the evaluation design justifies it. It is **an explicit methodological choice**, not a fact that all unjudged documents are irrelevant. NIST's work on incomplete and biased judgments explains why this assumption can break down for large or changing collections.

### 9.2 Why a “better model” can look worse in an incomplete pool

Suppose your new retriever discovers a genuinely relevant document that older systems never returned. Because it was not in the historical annotation pool, that document is **unjudged**. A scoring script that treats missing labels as grade zero will penalize the new system for finding useful information.

Before rejecting the new model, sample those new top-ranked documents and have qualified reviewers evaluate them. Record the annotation update, keep the original evaluation version, and re-run both systems against the same updated labels. The purpose is to improve evidence, not retroactively change the benchmark to flatter one model.

## 10. Code walkthrough: a measurable evaluation harness

The included Python module `rag_metrics/core.py` is intentionally small enough to inspect. The important design is not a particular framework API; it is the contract around the math.

### 10.1 Metric calculation with explicit judgment lookup

The following abbreviated example illustrates the central idea:

```python
from rag_metrics import metric_for_query

q = {"id": "q01", "split": "test", "answerability": "answerable",
     "support_sets": [["d01"]]}
qrels = {"d01": 2, "d02": 0}
ranking = ["d02", "d01"]

result = metric_for_query(q, qrels, ranking, k=2, threshold=2)
assert result["precision_at_k"] == 0.5
assert result["recall_of_judged_positives_at_k"] == 1.0
assert result["mrr_at_k"] == 0.5  # Per-query RR@2
```

The full implementation also handles unjudged positions, no-answer cases, support groups, invalid cutoffs, mismatched snapshots, and run validation. The function never claims that an unjudged result is negative.

### 10.2 Execute the lab

From `career-forge-rag-m03-c03-lab/`:

```bash
python run_lab.py report --run baseline --split test --k 2
python run_lab.py report --run candidate --split test --k 2
python run_lab.py compare --split dev --k 2
python run_lab.py compare --split test --k 2 --json --output metrics-report.json
python -m unittest discover -s tests -v
```

Try a different relevance threshold, but interpret the changed meaning:

```bash
python run_lab.py report --run baseline --split test --k 2 --threshold 1
```

At threshold 1, `q03/d13` is counted as a relevant result. Under the stricter answer-bearing threshold 2, it is not. That may make one metric look better, but it does not mean the same task definition was evaluated.

### 10.3 Read the output deliberately

The output includes:

```text
macro judged-positive Recall@k=1.0000 (not exhaustive recall)
macro strict P@k=0.5000 (n=5)
macro strict MRR@k=0.5000 (n=5)
support-set complete=5/5
```

For the candidate, strict test MRR@2 becomes `1.0000` while strict test P@2 and judged-positive capture remain unchanged. On dev, the candidate improves multi-source support completion but regresses `q02`'s reciprocal rank.

The report exposes these constraints rather than trying to make the numbers look more authoritative than the data supports. That is an engineering feature, not an inconvenience.

## 11. Interpretation: macro, micro, and sample size

**Macro averaging** computes a score for each eligible query and then averages those query scores. Each query has equal weight, regardless of how many relevant documents it has. Macro reporting makes it easier to observe changes for different user intents, but a tiny slice can still be dominated by one case.

**Micro aggregation** pools hits and denominators across queries before computing a ratio. It implicitly weights queries with more opportunities to contribute to the numerator and denominator. In particular, the sum of per-query relevant counts makes micro recall weight queries with more labeled positives more heavily.

These are not the same contract. In our lab we **implement macro metrics only** and retain counts so a future micro implementation can be specified explicitly. If another dashboard shows a different number, verify whether it uses macro or micro averaging before assuming its computation is wrong.

Also verify:

- Does `k` match the number of context chunks the generator actually receives?
- Are qrels attached to **documents** while the system returns **chunks**? If so, what mapping is used?
- Are duplicates counted once per unique document, or can overlapping chunks crowd out diversity?
- Are judged positives potentially incomplete?
- Were no-answer queries excluded or given a special convention?
- Is the relevance threshold grade 1 or grade 2?
- How many cases have complete enough judgments for each metric?

The lab's primary report intentionally prints `n=` for strict Precision@k and MRR@k. When two variants have different eligibility counts, their averages should not be presented as a head-to-head verdict without examining which cases were dropped.


> **Pause & retrieve:** Which conclusion becomes uncertain when top-k contains unjudged documents?

## 12. Production engineering decisions

> **Reading session 3/3 · ~15 min** — Production engineering decisions. Focus on the examples and confirm the stated limitation before continuing.

A good evaluation report should be reproducible, actionable, and honest about what it cannot measure. That means going beyond a Python function and establishing a repeatable process.

### 12.1 Version the full experiment

Store the following for each candidate:

| Artifact | Why it matters |
|---|---|
| Corpus version and content digest | Ensures the run and labels refer to the same evidence |
| Query dataset version | Preserves task definitions and development/test boundaries |
| Qrels version and relevance policy | Controls what “relevant” means |
| Retriever configuration | Includes encoder, tokenizer, index revision, filters, query rewrites and top-k |
| Ranked document IDs | Enables recomputation and case-level review |
| Metric definitions | Captures cutoff, denominator, empty-query policy and unknown-label handling |
| Per-query outputs | Reveals regressions hidden in aggregate values |
| Environment and code revision | Makes subsequent replays interpretable |

When metadata filtering is used, evaluate on **authorized candidate pools**. A ranking that accidentally includes a document from another tenant is not simply a relevance failure; it can be an access-control incident. The synthetic fixture's single `demo-org` scope is not a substitute for trusted identity enforcement.

### 12.2 Make metric-driven regressions actionable

A CI check might require Recall@k not to degrade beyond a threshold and also review a set of critical questions for individual regressions. However, thresholds alone can create incentives to tune away the reported symptom rather than the underlying problem. Start with a documented policy: which tasks are critical, which regressions are acceptable, and which require manual review.

Do not promote an experiment merely because its mean MRR increases on five synthetic cases. For a credible release decision, you need representative queries, sufficient reviewer coverage, controlled comparison, repeatability, and an explicit plan to monitor actual user outcomes after deployment.

### 12.3 Separate quality metrics from operating metrics

Retrieval metrics measure effectiveness against reference labels. **Latency, CPU, memory, token use, index build time, storage cost, and request error rate** describe operating behavior. Moving a runbook from rank two to rank one may improve retrieval quality but introduce an unacceptable runtime cost if it requires a large reranker on every request.

Keep both types of measures visible. Likewise, do not infer answer groundedness from a good retrieval score. A generator can ignore perfect evidence, summarize it inaccurately, or cite a source that does not support its claim. Those are distinct evaluation objectives addressed in later chapters.

### 12.4 Protect evaluation data and reviewer trust

Evaluation questions can originate from support records, incidents, private documents, or users. Avoid exporting personal information, sensitive passages, credentials, or unapproved internal references into fixtures or logs. Control who can view source text and reviewer annotations. Document corpus retention and deletion rules. The sample's `synthetic://` URIs carry no real operational secrets, but production corpora often do.

Do not send confidential evaluation data to an external LLM evaluator without approval and an appropriate data-handling agreement. This chapter intentionally computes deterministic metrics offline to keep that boundary clear.

## 13. Common mistakes and how to debug them

**Mistake 1: Treat cosine similarity as Precision@k.** A score of `0.91` from an embedding model is a similarity calculation under that model's score convention, not evidence that 91% of retrieved items are relevant. You still need explicit relevance judgments to calculate precision.

**Mistake 2: Report Recall@k as exhaustive with sparse qrels.** If only a handful of relevant documents were identified, you are measuring recovery of those known positives. A new retriever can surface other relevant evidence that your qrels do not recognize.

**Mistake 3: Compute MRR with the first result only.** The reciprocal rank is based on the **first relevant result**, wherever it appears within the cutoff. If that result is at rank four, RR@5 is `0.25`. If none appears by `k=5`, RR@5 is zero under this convention.

**Mistake 4: Compare two mean scores with different case counts.** A metric evaluated on two easy queries is not comparable to one evaluated on ten representative queries. Look at the split and `n`, especially when unjudged results cause strict estimates to be missing.

**Mistake 5: Forget multi-evidence tasks.** A top-ranked document can be relevant but insufficient. Record minimal support sets and test evidence completion separately.

**Mistake 6: Assign zero to no-answer Recall@k automatically.** Zero known positives means the ordinary recall denominator is zero. Define and report an explicit policy, and evaluate answer abstention separately.

**Mistake 7: Change your relevance threshold without renaming the experiment.** Counting “topically related” passages as relevant can inflate a retrieval score without improving answer support. Report both the threshold and the review rubric.

**Mistake 8: Attribute a score change to the retriever without controlling data.** If the corpus or qrels change between runs, score differences can reflect data drift. Freeze inputs, then compare model or index changes one at a time.

## 14. Exercises, assessments, and completion evidence

The mandatory exercises are ordered from arithmetic to diagnosis and decision-making. Do not look only for the highest number; justify which quantity answers the specific product question.

### Exercise A — Compute a ranking by hand

For a question with **three known relevant documents**, the top five returned documents have explicitly judged binary relevance:

```text
rank:        1  2  3  4  5
relevant:    0  1  0  1  0
```

Compute P@5, Recall@5 (assuming the relevant set is complete), and RR@5. Explain why the answers differ. **Check:** P@5 = `2/5 = 0.40`, Recall@5 = `2/3 ≈ 0.667`, RR@5 = `1/2 = 0.50`.

### Exercise B — Two rankings, same hits

Compare `A = [wrong, correct]` against `B = [correct, wrong]` at `k=2`, with both documents explicitly judged. Which metrics change? Why would an application that uses only the first source care about that change? **Check:** P@2 and Recall@2 remain equal; RR@2 rises from `0.50` to `1.00`.

### Exercise C — Make missing judgments visible

Run `python run_lab.py report --run baseline --split dev --k 2`. Inspect `q09`. Explain why P@2 is not a point value but RR@2 is. Increase `k` to three. Which queries now have too few judgments for exact precision? Show how you would prioritize new annotations.

### Exercise D — Investigate the multi-source regression

Compare both runs on `q04` with `k=2`. Report judged-positive recall and support-set completion for each. Then compare on `q02`. Your decision memo must contain **both** the improvement and the regression—not merely one aggregate score.

### Exercise E — Change the relevance policy

Repeat the test experiment at thresholds 2 and 1. Find the query where the change makes a grade-1 document count as relevant. Explain why the expanded definition may be suitable for exploratory search but not for a technical-answer assistant requiring direct evidence.

### Exercise F — Write a production-ready evaluation proposal

Create a one-page plan covering query sourcing, corpus snapshotting, annotation review, relevant grading, permission scope, dev/test partitions, metric cutoffs, missing judgments, operational metrics, and per-query regression reviews. State at least two things you would **not** infer from the scores.

### Completion rubric (10 points)

| Criterion | Points |
|---|---:|
| Correct manual P@k, Recall@k and RR@k calculations | 2 |
| Correct explanation of different metric objectives | 2 |
| Correct handling of unjudged and no-answer cases | 2 |
| Correct analysis of `q04` multi-evidence and `q02` regression | 2 |
| Reproducible outputs and a defensible engineering decision | 2 |

**Pass suggestion:** at least **8/10** and no critical misconception that unjudged means irrelevant or that an MRR increase proves generated answers are correct. Passing unit tests is necessary for the coding deliverable but is **not sufficient** for the learning outcome: students must explain the meaning of the numbers.

## 15. Field checklist

Before you share a retrieval-quality chart, answer each question:

- [ ] Are the corpus, run and label versions identical?
- [ ] Is the relevance threshold defined and appropriate to the task?
- [ ] Is the cutoff `k` explicit and meaningful for the application's context budget?
- [ ] Are the qrels complete enough for the claim being made?
- [ ] Is *unjudged* distinguishable from grade zero?
- [ ] Are no-answer cases counted separately with a documented policy?
- [ ] Are multi-document evidence requirements measured explicitly where necessary?
- [ ] Are metrics reported with sample sizes and a named dev/test split?
- [ ] Are per-query improvements and regressions visible?
- [ ] Are latency, cost, access control, grounding and user outcomes evaluated separately?
- [ ] Does the report clearly distinguish simulated fixtures from measured production results?

## 16. Summary and next chapter

Precision@k, Recall@k and MRR@k are not three competing versions of “accuracy.” They describe **how much of the result set is useful**, **how much of the relevant evidence was recovered**, and **how early the first relevant item appears**. They often disagree for legitimate reasons.

The lab's synthetic comparison shows that a retriever can raise MRR substantially **without changing Precision@k or capture of judged positives**. It also shows why incomplete qrels, multi-source questions, no-answer cases and sample size complicate evaluation. The best engineer does not merely calculate more metrics; they can defend the **meaning and limitations** of each one.

**Next:** `rag.m03.c04 — Grounding, Citation Quality and Abstention`. We will cross the boundary from **retrieval** into the **answer itself**: verifying whether claims are supported, citations point to appropriate evidence, and an assistant can abstain when evidence is insufficient.

### Source provenance and further reading

**Supplied teaching material:** `Production-RAG.txt`, especially discussion of retrieval relevance and comparators around 2:00–2:08, and tracing/evaluation around 2:24–2:25. The transcript **does not** establish the formal metrics methodology; that remains a declared `RAG-14` coverage gap.

**Primary external references reviewed:**

1. NIST / TREC. *trec_eval* official implementation and measures: https://github.com/usnistgov/trec_eval (especially measures `P`, `recall`, `recip_rank`, and `unj`).
2. NIST. *TREC evaluation measures*: https://trec.nist.gov/pubs/trec20/appendices/measures.pdf (including discussions of incomplete judgments and bpref).
3. NIST. *Bias and the Limits of Pooling for Large Collections*: https://www.nist.gov/publications/bias-and-limits-pooling-large-collections.
4. BEIR project. *Metrics available*: https://github.com/beir-cellar/beir/wiki/Metrics-available and reference implementation https://github.com/beir-cellar/beir/blob/main/beir/retrieval/evaluation.py.

**Implementation note:** The definitions and strict missing-label reporting conventions in this educational lab are documented choices. They are **not claimed to be exact behavioral reproductions** of `trec_eval`, BEIR, or any vector database. In particular, conventional benchmark implementations may score incomplete judgments under different, explicitly stated assumptions.
