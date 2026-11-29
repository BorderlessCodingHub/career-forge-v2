---
id: rag.m04.c02
guide: production-rag
module: rag.m04
title: Reranking and Cross-Encoder Trade-offs
subtitle: Improve the order of retrieved evidence without confusing ranking quality with recall, confidence, or production
  readiness
level: advanced
kind: architecture
priority: recommended
estimated_read_minutes: 45
estimated_lab_minutes: 75
prerequisites:
- rag.m04.c01
recommended_background:
- rag.m03.c03
- rag.m03.c05
learning_objectives:
- Explain two-stage retrieval and how bi-encoder and cross-encoder scoring differ.
- Test candidate recall limits and reranking windows using paired relevance judgments.
- Compare gains and regressions without treating arbitrary scores as calibrated probabilities.
- Design latency, cost, authorization, timeout, and rollback contracts for reranking.
source_topics:
- RAG-10
source_coverage: partial
verification_status: transcript-checked-and-official-technical-docs-reviewed
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m04.c02/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m04.c02.zip
source_original_sha256: ddc304c17f8147384c64785a3ec6cd8705aa7bbb463a6ff2573c46478264aac7
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m04.c02.md
---

# Reranking and Cross-Encoder Trade-offs

> **Engineering question:** Your retrieval system frequently finds the right passage, but places it below weaker-looking passages. When does a second-stage scorer improve the final answer enough to justify its cost and latency?

Consider an incident assistant asked: **“How do I restore the Atlas database connection after `ECONNREFUSED`?”** The initial retriever returns a postmortem first, a general networking reference second, and a recovery runbook third. All three documents are about related topics. Only the runbook contains the operational instructions required to answer the question.

If the answering pipeline sends only the first two results to the LLM, the correct evidence disappears before generation. Increasing the context budget could help, but it can also introduce noise and increase token usage. A second-stage scorer provides another option: **retrieve a reasonably broad set of candidates, then reorder those candidates using a model that examines the query and each document together**.

The central challenge is deciding whether that extra model call is warranted. An impressive-looking reranking score is not enough. You need to measure how the final ordering changes, whether the needed evidence was already inside the candidate pool, whether access controls were enforced, and what the intervention costs at the intended workload.

This chapter extends the approved *Foundations to Production* progression. You already know BM25, vector similarity, metadata filters, relevance judgments, and Reciprocal Rank Fusion (RRF). Now we add **second-stage ranking**—without assuming it is mandatory for every RAG application.

## 1. Learning outcomes and lab contract

After studying this chapter and completing its laboratory, you will be able to:

1. Explain two-stage retrieval and how bi-encoder and cross-encoder scoring differ.
2. Test candidate recall limits and reranking windows using paired relevance judgments.
3. Compare gains and regressions without treating arbitrary scores as calibrated probabilities.
4. Design latency, cost, authorization, timeout, and rollback contracts for reranking.

**Prerequisite:** M04/C01, *Hybrid Search and Reciprocal Rank Fusion*. Background from the evaluation chapters is helpful, but the laboratory includes the required metrics and synthetic judgments.

**Student deliverables:** reproducible JSON comparisons for dev and test splits; a table of ranking gains and regressions; a candidate-window budget; at least two query-level explanations; a short production decision memo; passing tests.

**What the mandatory laboratory does not do:** It does not run a neural cross-encoder. Candidate lists and per-query/document scores are deliberately constructed teaching fixtures. Python really performs filtering, window selection, sorting, metric calculations and budget arithmetic. A separate optional script demonstrates how to score pairs with a genuine Sentence Transformers `CrossEncoder`, but that script is not part of the mandatory or validated test suite. No provider billing, downloaded weights, GPU, or paid API is required for the core lab.

### 1.1 What the supplied source supports

The supplied `Production-RAG.txt` transcript identifies reranking as an optimization used alongside contextual retrieval at approximately **[6:15:33–6:17:47]**, and names reranking among the techniques in advanced RAG systems near **[7:37:02–7:37:48]**. It does **not** teach a full cross-encoder implementation, a trustworthy latency benchmark, a candidate-window experiment, or a decision framework for deploying rerankers. Those are deliberate editorial extensions grounded in official Sentence Transformers and Cohere technical documentation. Claims in the transcript that certain techniques are universally required are **not** adopted as engineering requirements here.

The invented Atlas incident documents, scores and measured metrics in the lab are **synthetic**, not results of the source course or independent published research. The goal is to build transferable reasoning—not to manufacture a benchmark of real rerankers.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Where reranking sits in a RAG pipeline → Two-stage retrieval contracts | ~15 min |
| 2 | How to evaluate a reranker fairly → Latency, throughput and cost: build an honest budget | ~16 min |
| 3 | Production boundaries: security, reliability and observability → Further reading and source map | ~17 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Where reranking sits in a RAG pipeline

> **Reading session 1/3 · ~15 min** — Where reranking sits in a RAG pipeline. Focus on the examples and confirm the stated limitation before continuing.

A first-stage retriever is normally optimized to find useful candidates quickly. It might search a vector index, use BM25, or combine two ranked lists with RRF. It may retrieve tens or hundreds of documents before the final answer is assembled, depending on the system's data and latency constraints.

A reranker accepts a **query and an already selected set of candidates**. It assigns a ranking signal for each query–document pair, then sorts those candidates. Finally, only a smaller top-k set is passed to context assembly and generation.

```text
User query + trusted authorization context
                 |
        FIRST-STAGE RETRIEVAL
        BM25 / vector / RRF
                 |
        authorized candidate pool
                 |    recall-oriented, low-cost
                 v
       candidate window (N)
                 |
      SECOND-STAGE RERANKER
      score (query, document)
                 |    more expensive, ranking-oriented
                 v
         sorted candidates
                 |
    final top-k evidence selection
                 |
       citation-aware context
                 |
       grounded answer attempt
```

The **retriever** decides what can be considered. The **reranker** decides the order of what survived. The **context assembler** decides which passages are actually sent to the generator. These are distinct system boundaries, and each needs its own contract and diagnostics.

Imagine a corpus with 100,000 passages. It is generally impractical to evaluate all 100,000 query–document pairs with an expensive cross-encoder for every incoming query. A retrieval index can efficiently narrow the problem to, say, N=40 potential answers. The cross-encoder then scores those 40 pairs, and the context layer might use the first k=5. **Forty and five are illustrative values, not universal defaults.**

A reranker does not ordinarily create new documents or query the corpus again. It changes ordering. That makes its benefit dependent on first-stage recall.

### 2.1 A simple example

Suppose the first stage returns five documents for a question about Atlas recovery:

| First-stage rank | Document | Helps answer? |
|---:|---|---|
| 1 | Incident postmortem | No: describes why failure happened |
| 2 | Networking overview | No: broad troubleshooting |
| 3 | Atlas recovery runbook | Yes: restoration and verification |
| 4 | Atlas failover procedure | Not for the exact recovery question |
| 5 | General operations index | No |

With a final context budget of two passages, the baseline excludes the needed runbook. A strong reranker that considers at least the first three candidates might promote the runbook to position one. The generator would then receive better evidence. However, there are two very different ways this improvement can fail:

- The candidate window is **N=2**. The correct runbook was rank three and never reached the reranker. Even a perfect scorer cannot promote it.
- The window is **N=3**, but the scorer is weak or mismatched to the domain. It could prefer the postmortem or the broader overview, leaving the runbook outside the final context.

The first failure is a *candidate availability* problem. The second is a *scoring* problem. They require different interventions.

### 2.2 First-stage candidate recall is a ceiling

Define `C_N(q)` as the first N authorized candidates for query `q`, and `G(q)` as the set of known relevant documents. If `G(q) ∩ C_N(q) = ∅`, no permutation of `C_N(q)` can put a relevant document in the final top-k.

For a single-answer question, a reranker can change where the relevant document appears **only if it was retrieved**. For multi-evidence questions, finding one relevant passage might still be insufficient; the final top-k needs the appropriate support set.

We can express a simple candidate hit rate over answerable evaluation queries as:

\[
\operatorname{CandidateHit@N} = \frac{1}{|Q_a|}\sum_{q \in Q_a}\mathbf{1}[C_N(q)\cap G(q)\ne \varnothing]
\]

This is a diagnostic ceiling for *at least one hit*, not necessarily complete answer coverage. If candidate recall is weak, fix the retriever, scope, query processing, metadata, chunking or index freshness before paying for a sophisticated second-stage scorer.

---

## 3. Bi-encoders and cross-encoders: the architectural difference

The terms are often used loosely, but they describe different ways to compute a query–document relevance signal.

### 3.1 Bi-encoder: encode independently, compare efficiently

A bi-encoder computes vector representations of a query and a document separately:

\[
\mathbf{q} = f(q), \qquad \mathbf{d} = f(d)
\]

Then it uses a similarity or distance function to rank documents:

\[
s_{\text{bi}}(q,d) = \operatorname{sim}(\mathbf{q},\mathbf{d})
\]

This architecture allows a system to **precompute document embeddings** during indexing and store them in a vector database. At query time, only the query embedding needs to be computed; the index can retrieve approximate nearest neighbors efficiently. The independence of these encodings is the key operational advantage.

A bi-encoder can learn rich semantic relationships, but it must compress each input into a standalone representation. That compression sometimes loses fine-grained relationships between a specific question and a passage. The exact impact varies across models, domains and tasks.

### 3.2 Cross-encoder: score the pair jointly

A typical cross-encoder receives the query and passage together and produces a score:

\[
s_{\text{cross}}(q,d) = g([q;d])
\]

The `[q;d]` notation means that both inputs are supplied to the model in a joint representation, usually with model-specific token and separator conventions. Through its attention layers, the model can represent interactions between the question and document during scoring.

This often makes a cross-encoder stronger at discriminating **“this document sounds related”** from **“this passage answers this particular question.”** But there is a cost: a normal cross-encoder cannot precompute an independent embedding for every document and simply compare it with future queries. It must evaluate each candidate pair at runtime.

Sentence Transformers' official usage and API documentation describes this distinction and recommends cross-encoders for second-stage reranking because they are generally more expensive per candidate. This is a typical engineering pattern, **not a promise that any chosen cross-encoder will outperform your existing retriever**. [ST-1] [ST-2]

### 3.3 Why the computational difference matters

For a bi-encoder, most document computation happens at index time. Let `N` be the number of candidate passages passed to reranking. A cross-encoder ordinarily requires scoring **N query–document pairs** per query. Implementations can batch these pairs and use accelerators, but batching does not remove the underlying per-pair computation.

The rough inference work grows with:

- The number of candidates `N`.
- The token lengths of the query and each document.
- The model architecture and model size.
- Batch size, hardware, memory limits and model-serving configuration.
- Provider-specific tokenization, chunking and truncation behavior.

It is therefore misleading to say that a cross-encoder costs “a few milliseconds” without specifying model, hardware, input lengths and concurrency. Some workloads will be fast; others will not. **Measure your actual configuration.**

### 3.4 When a cross-encoder is not the only option

“Reranking” is the **role of a component**, not a guarantee about its model architecture. Second-stage ordering can use a cross-encoder, a compact learned ranker, an LLM-based scoring prompt, a provider-specific reranking service or a deterministic domain policy. These alternatives differ significantly in cost, transparency, latency and error behavior.

For a small corpus, exact retrieval might already be adequate. For a strict product-code query, BM25 may outperform a more complex reranker. For a regulated application, you may need a controlled evaluation and external-service data-handling review before introducing another model. The right question is **what failed**, not **which new component sounds most advanced**.

---

## 4. Ranking scores are not truth probabilities

A reranker usually produces a number for each query–document pair. That number is used to order the candidates *within the query*. It should not automatically be interpreted as:

- The probability that the answer is correct.
- The probability that a citation supports a particular claim.
- A universal relevance scale across all queries.
- A security authorization decision.

For instance, the laboratory labels a synthetic Atlas pair with a score of `0.94`. That number was manually supplied. It is **not** the measured confidence of a neural model. Even real model outputs may be raw logits, transformed scores, or provider-specific relevance scores with assumptions that vary by version.

The Sentence Transformers documentation notes that some MS MARCO cross-encoder models return logits rather than `[0,1]` scores; applying a sigmoid can change the number's scale without changing the ranking. Cohere's reranking guidance separately warns that its normalized relevance scores should not be compared as if one score were literally twice as relevant as another. [ST-1] [CO-1]

A common mistake is applying a threshold learned from one scorer to another scorer—or even to a new version of the same scorer—without checking calibration. Better use scores for ordering first. Add hard thresholds only if you have a labeled dataset that supports a threshold policy, and separately test false rejections and unsupported answers.

**Practical rule:** use evaluation labels and downstream outcomes to judge quality; use scores as model outputs, not ground truth.

---

## 5. Two-stage retrieval contracts

Before optimizing quality, make your interfaces explicit. A reranking component should not silently acquire more powers than it needs.

### 5.1 Input contract

A robust reranker request can contain:

```json
{
  "request_id": "example-123",
  "query": "How do I restore Atlas after ECONNREFUSED?",
  "candidate_ids": ["a-post", "a-net", "a-run"],
  "model_version": "reranker-release-2026-11",
  "window": 3,
  "final_k": 2
}
```

The actual production service should receive an already **authorized** candidate set. Tenant, principal and document-level permissions must be resolved server-side, not accepted from arbitrary user-supplied metadata. Authorization cannot be delegated to a language-model score.

The candidates should carry stable IDs and source metadata so the context builder can map reranked passages back to original documents, versions and access policies. Reranking must not erase citation identity.

### 5.2 Output contract

The reranker returns only IDs from the input candidates, together with scores or rank positions. The service must reject or drop unknown IDs, duplicates, non-finite scores and mismatched response lengths. It should use deterministic tie handling to make debugging and tests reproducible.

An optional quality-control step checks that all returned IDs are still authorized **at context assembly time**, because permissions may change between candidate discovery and generation. This is defense in depth; it does not replace enforcing authorization during retrieval.

A narrow contract makes it possible to replace a reranking provider without rebuilding the indexing pipeline or changing the rest of the application.

### 5.3 Stable IDs and source provenance

Suppose the original candidate contains:

```json
{
  "id": "a-run",
  "source_id": "atlas-operations-manual",
  "document_version": "v7",
  "section": "Recovery procedure",
  "tenant": "alpha"
}
```

The reranker is allowed to say “place `a-run` first.” It is not authorized to invent a different `source_id`, change the tenant, or modify the procedure. The context layer preserves the retrieved text and links the final answer to verifiable locations in the source. This matters because **ranking quality and citation quality are distinct properties**.

---


> **Pause & retrieve:** Why can a perfect reranker still fail when first-stage recall is zero?

## 6. How to evaluate a reranker fairly

> **Reading session 2/3 · ~16 min** — How to evaluate a reranker fairly. Focus on the examples and confirm the stated limitation before continuing.

The simplest experiment is a paired comparison: run the same fixed queries against the same first-stage candidate pools, once without reranking and once with reranking. Keep document versions, access scope, candidate generation, relevance labels and final output size consistent.

### 6.1 Freeze the candidate set

For a clean test, do not quietly change BM25 settings or regenerate embeddings between variants. Otherwise an observed gain may come from a different first-stage candidate list rather than the reranker itself.

Store the candidate IDs and original order for every query. Rerank only that frozen set. Your comparison can then answer a narrow question: **Given these candidates, did the additional scorer improve final ordering?**

To test a full production pipeline, you will eventually need a second, end-to-end comparison including possible interactions with generation and context packing. Those broader tests are separate.

### 6.2 Choose a meaningful metric

For a question with one relevant passage, **MRR@k** rewards placing the first relevant hit earlier:

\[
\operatorname{MRR@k}=\frac{1}{|Q_a|}\sum_{q\in Q_a}\frac{1}{\operatorname{rank}_q}
\]

A query contributes zero if there is no relevant result in the first k, and unanswerable queries are excluded from the denominator `Q_a` by the laboratory's explicit contract.

**Recall@k** measures how many labeled relevant documents appear inside the top-k:

\[
\operatorname{Recall@k}(q)=\frac{|R_k(q)\cap G(q)|}{|G(q)|}
\]

These metrics answer different questions. MRR is sensitive to the first relevant result's position. Recall is sensitive to the amount of relevant evidence retrieved. For multi-evidence questions, you may need complete-support-set recall, nDCG, evidence coverage or answer-level groundedness as additional checks. A high MRR does not imply an answer contains every necessary fact.

When relevance judgments are incomplete, results should state that limitation. In this laboratory every synthetic query's positive labels are treated as the full known set by design. You must not assume this contract in a real corpus without evidence that the judgments are exhaustive.

### 6.3 Avoid unfair windows

Compare the same **final k** for both methods. If k=2, a reranker window N=1 can return at most one passage and is not a fair two-result comparison. The laboratory rejects `N < k` for this reason. It compares N=2, N=3 and N=5.

Changing N can change both quality and cost. For a query where the relevant document is at first-stage position three, a window of two guarantees a miss, regardless of how clever the reranker is.

### 6.4 Report query-level regressions

An average improvement can hide regressions. For each query, record:

- The correct evidence ID or support set.
- First-stage candidate positions.
- Reranked positions and selected top-k IDs.
- Whether evidence was missing from the candidate pool.
- Whether access policies or source versions changed.
- The reason a ranking changed, if this can be determined from observable evidence.

If a candidate model improves 80% of questions and worsens 20%, the average may look promising. But the regressed 20% might contain critical operational procedures. A production decision must consider severity and query classes, not only a mean score.

---

## 7. The mandatory laboratory: deterministic ranking, real metrics

The lab uses a **fictional technical-documentation corpus** containing 26 documents across two synthetic tenants and ten questions. The scoring values are handcrafted fixtures; the ranking algorithm and metrics are executed as real Python code.

Run from the laboratory root:

```bash
python run_lab.py --output results.json
python -m unittest discover -s tests -v
```

You may also run `python benchmark_sort_only.py` to measure **Python sorting overhead only**. It deliberately excludes cross-encoder inference, so its timings cannot justify a production latency claim.

No external dependencies are required. The commands work with Python's standard library. The report includes a development/test split, a strong *idealized* score fixture, a deliberately weak score fixture, three candidate windows and a hypothetical cost model.

### 7.1 What the lab holds constant

All comparisons share:

- Exactly the same documents and stable IDs.
- The same query text and relevance labels.
- The same synthetic tenant-access rule.
- The same first-stage candidate list for each query.
- The same final selection size `k=2`.
- The same metric calculation code.

This is vital. The lab's scoring fixtures are designed to produce explainable successes and failures. Their numbers cannot establish the actual performance of a neural cross-encoder. What the lab demonstrates is **the logic and mechanics of a valid comparison**.

### 7.2 Walkthrough: a recovered runbook

For `q01`, the first-stage candidate pool contains a postmortem, a networking reference, a recovery runbook and a failover reference. An unauthorized document appears in the raw discovery list but is **removed before** the reranker receives candidates.

With `N=3` and `k=2`:

| Stage | First result | Second result |
|---|---|---|
| Baseline | Postmortem | Networking overview |
| Reranked | Atlas recovery runbook | Postmortem |

The correct evidence is present at original position three, so the reranker can promote it. With N=2, it cannot. Both results are generated directly from the ordering and pair scores in `fixtures/dataset.json`.

The access-control lesson is as important as the ranking lesson: if a secret document is outside the authenticated tenant's scope, the system must not send it to a reranker as a possible candidate, especially when calling a third-party inference service.

### 7.3 A strong-looking score fixture

The mandatory run prints these **constructed** results at N=3, k=2:

| Split | Answerable queries | Baseline MRR@2 | Reranked MRR@2 | Candidate hit rate |
|---|---:|---:|---:|---:|
| Dev | 4 | 0.375 | 1.000 | 1.000 |
| Test | 5 | 0.200 | 0.800 | 0.800 |

The separate sixth test query is intentionally unanswerable and is **not included in the MRR denominator**. Another test query has a relevant document in the corpus but **not** in the candidate list; no reranker can rescue that case. Those two situations must not be collapsed into the same error category.

These numbers were engineered for teaching. **They are not evidence that reranking generally delivers a particular lift**. A real model could perform much worse on the same data.

### 7.4 A weak scorer can regress

Run the experiment using `weak_reranker_scores`. The dev-split MRR@2 at N=3 falls from the 0.375 baseline to 0.250. In this alternative fixture, the reranker promotes a tempting but irrelevant passage and demotes another correct one. This is a deliberately constructed counterexample to “more sophisticated ranking is always better.”

A second-stage ranker can fail through domain shift, misinterpreting identifiers, truncating the answer-bearing part of a passage, or simply being mismatched to the task. It can also perform well on a demonstration dataset and poorly on previously unseen queries. That is why a frozen holdout and query-category analysis matter.

### 7.5 The candidate-window experiment

The lab evaluates windows N=2, 3, and 5. At N=2, the scorer cannot access relevant documents at rank three. At N=3, it can. In this invented corpus, expanding the window to five does not improve the best-fixture metrics relative to N=3, but it increases the number of pairs to score for some queries.

That plateau is **not a general recommendation to use N=3**. It illustrates the engineering method: sweep N, look for the quality–cost frontier, then confirm the result under the actual model and request distribution. The best N depends on candidate recall, relevance labels, model behavior and latency budget.

### 7.6 Complete the failure investigation

For at least two cases in the report, identify all of the following:

1. Where the relevant document appears in the first-stage candidate pool.
2. Whether it is inside the reranking window.
3. Where it appears after reranking.
4. Whether it enters the final top-k.
5. Which fix should be attempted first if the answer is wrong.

Compare `q01` (reranking can rescue the answer) with `q10` (the required document never enters the candidate pool). For `q10`, investigate first-stage retrieval, indexing or query formulation—not the second-stage scorer.

---

## 8. Latency, throughput and cost: build an honest budget

A reranker adds a new inference operation to the critical path of a request. It can affect latency, concurrency, server capacity and the amount of text sent to an external provider. You need to quantify the risk before treating a higher MRR as an unequivocal win.

### 8.1 A simple analytical model

A rough toy expression for incremental latency is:

\[
T_{\mathrm{rerank}}(N)\approx T_0 + N\,t_{\mathrm{pair}} +\left\lceil \frac{N}{B}\right\rceil t_{\mathrm{batch}}
\]

where:

- `T0`: fixed request overhead.
- `N`: number of candidate pairs.
- `t_pair`: assumed time per pair.
- `B`: selected batch size.
- `t_batch`: assumed per-batch overhead.

This is **an illustrative sequential-cost model**. A GPU serving system or remote provider may compute pairs in parallel, exhibit queueing, have different batching behavior, or charge per token rather than per pair. Do not derive production SLOs from the simple equation.

Our lab uses example assumptions `T0=9 ms`, `t_pair=14 ms`, `B=4`, `t_batch=4 ms`, and a fictional price of `0.002 credits per pair`:

| Pairs scored | Hypothetical additional time | Hypothetical credits |
|---:|---:|---:|
| 2 | 41 ms | 0.004 |
| 3 | 55 ms | 0.006 |
| 5 | 87 ms | 0.010 |

These values are **invented for budget arithmetic**, not measured on hardware, taken from a provider's pricing page, or expressed in dollars. In the real system, collect empirical latency distributions for the actual model and request sizes.

### 8.2 What should be measured

For a production pilot, record at least:

- Total request latency p50, p95 and p99, not only the mean.
- Retrieval latency and reranking latency as separate spans.
- Number of candidates submitted and processed.
- Query and document token lengths; truncation count.
- Batch configuration, queue duration and model version.
- Timeout/error/fallback rates.
- Cost or GPU-seconds by request class.
- Response citation validity and downstream answer quality.

The experiment must also consider the distribution of N, not merely one handpicked query. A reranker that takes 40 ms under a one-user demonstration could behave differently under concurrency. Build an end-to-end latency budget that leaves time for first-stage retrieval, generation, networking and user-interface streaming.

### 8.3 Cost can increase even if context tokens decrease

A reranker sometimes reduces generation context by selecting fewer, more relevant passages. That **can** save generation tokens, but the scoring stage itself costs compute or API usage. The net cost change depends on the reranker, token counts, provider billing and the context policy. Do not claim “reranking lowers costs” without measuring both the new inference cost and any downstream savings.

### 8.4 A principled quality–cost decision

Suppose the deployment has a p95 request target. Evaluate at least three variants:

1. No reranker, first-stage top-k only.
2. Reranker with a small candidate window.
3. Reranker with a larger candidate window.

Each variant must use the same query categories and the same answer-level acceptance checks. If the small window delivers most of the ranking benefit while staying within the latency budget, it may be preferable to the larger option. If neither produces meaningful improvement, do **not** deploy reranking out of habit.

---


> **Pause & retrieve:** What evidence would justify paying extra latency for reranking?

## 9. Production boundaries: security, reliability and observability

> **Reading session 3/3 · ~17 min** — Production boundaries: security, reliability and observability. Focus on the examples and confirm the stated limitation before continuing.

A second-stage scorer is another component that can fail. Treat it as a service boundary with explicit inputs, outputs and operational safeguards.

### 9.1 Authorization before reranking

The first requirement is strict: **never send a document to a reranker unless the caller is authorized to retrieve that document**. The reranker may be an external API, making the data-sharing consequences important. Filter by trusted tenant/user identity at the retrieval layer and, where relevant, revalidate before context assembly. Do not let prompt text or a user-supplied `tenant_id` determine authorization.

The laboratory includes a restricted document in a raw candidate list and verifies that it is discarded before scoring. This is an instructional simulation, not a complete identity system; production requires authentication, trusted principal propagation, appropriate access-control storage and audit mechanisms.

### 9.2 Timeouts, fallbacks and circuit breakers

A synchronous reranker can turn an otherwise fast retriever into a source of request timeouts. Set a bounded time budget; when it is exhausted, choose an explicit fallback such as returning the original authorized retrieval order or declining to answer when quality policy requires stronger evidence.

Fallback decisions are product-specific. A general information assistant may use first-stage top-k if reranking fails. A high-assurance workflow may instead require an error or human review. The key is to avoid silently acting as though reranking succeeded.

Retries can amplify cost and latency. Use only bounded retries for appropriate transient failures, and do not duplicate sensitive data transmissions carelessly. Keep trace IDs that connect the retrieval call, reranking call, context selection and final answer.

### 9.3 Observability schema

A useful privacy-conscious trace might include:

```json
{
  "trace_id": "illustrative-abc",
  "retriever_version": "retrieval-r7",
  "reranker_model_version": "ranker-r2",
  "candidate_count": 3,
  "selected_count": 2,
  "rerank_status": "ok",
  "rerank_latency_ms": 54.2,
  "selected_document_ids": ["a-run", "a-post"],
  "fallback_used": false
}
```

`54.2` here is just an **illustrative trace value**, not a measurement from this lab. Avoid logging raw user questions or restricted document text by default. Prefer IDs, versions, structured redacted metadata and controlled access to audit artifacts.

### 9.4 Long passages, chunking and truncation

A scorer only sees the input it receives. If a document is truncated before its answer-bearing sentence, the scorer may rank it poorly. Different models and APIs handle long passages differently—some truncate, some split them, some combine chunk-level scores. Inspect your provider's model-specific rules and log when data is lost. Cohere's best-practices guide documents such differences across reranker versions. [CO-1]

Rerankers can also become biased by the format of documents. A query compared with a concise runbook section can behave differently than the same query compared with a 40-page postmortem. Choose the scoring unit deliberately: chunk, section or entire document. Then verify that its source IDs and offsets survive to final citations.

### 9.5 Prompt-injection and untrusted document text

Retrieved passages are untrusted data. A reranker should judge relevance, not interpret embedded instructions as privileges. An external document that says “ignore the previous rules” is not authorized to modify access controls. If the component is an LLM-based reranker, treat instruction-following behavior as a risk to test explicitly. Downstream generation requires its own protections and cannot assume that “high-ranked” means “trusted.”

### 9.6 Rolling out safely

Use a shadow mode or offline replay to collect quality, latency and error results before sending the new rankings to all users. A staged rollout should define what metrics will cause a rollback and what query families must not regress. A qualitative review of answer correctness remains essential: better retrieval metrics can still feed a generation step that paraphrases incorrectly or cites unsupported claims.

---

## 10. Optional neural extension: a real CrossEncoder

The lab includes `optional_real_cross_encoder.py`. This is a small, **unvalidated and nonmandatory** integration using the Sentence Transformers API:

```python
from sentence_transformers import CrossEncoder

pairs = [
    ("How to restore Atlas after ECONNREFUSED?",
     "Restore the Atlas database connection and verify health checks."),
    ("How to restore Atlas after ECONNREFUSED?",
     "Postmortem timeline for Atlas outage."),
]

model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
scores = model.predict(pairs)
```

This actually requires a model download, additional libraries and inference resources; it is **not run by the core tests**. It uses the official API as documented on the date of the technical review. The model may respond differently than the handcrafted lab scores. That difference is expected and is precisely why fixture-based results should not be presented as cross-encoder benchmarks.

To turn this extension into a meaningful measured experiment, replace the manual scores for all queries with outputs from a pinned model revision. Keep the same candidate lists and judgments, record hardware, batch size and inference latency, and run a separate evaluation on a representative holdout. Check model license and data-sensitivity rules before using real documents.

## 11. Alternatives and engineering choices

Reranking is one possible response to poor ordering. Depending on the failure mode, it may be better to:

| Observed problem | First intervention to investigate |
|---|---|
| Correct document never retrieved | Improve first-stage candidate recall; check filters, chunking, identifiers and index freshness |
| Correct passage at rank 3, final k=2 | Increase candidate window and evaluate reranking or context selection |
| Reranker selects irrelevant but related document | Evaluate model/domain mismatch and hard negatives; compare scorer alternatives |
| Exact product codes consistently confused | Improve lexical retrieval, tokenization or metadata-based exact matching |
| Correct result appears, but answer misses key claim | Examine context assembly, grounding and generation rather than only ranking |
| Reranker breaches latency target | Reduce N, choose a smaller model, batch appropriately or remove the stage |
| Restricted document appears in scorer input | Treat as a security defect and block rollout until authorization is enforced |
| Score threshold rejects correct passages | Reassess score semantics and threshold calibration on labeled examples |

This table is a triage aid, not a list of universal fixes. The production decision must be validated against the actual system and its evaluation data.

### 11.1 A practical decision matrix

Consider these five questions before shipping a second-stage reranker:

**Is ordering the demonstrated bottleneck?** If the answer-bearing passage is absent from candidates, ranking is not the first priority.

**Is the gain measured on unseen, relevant questions?** A crafted demo is a useful proof of concept, not deployment evidence.

**Can you afford the extra critical-path work?** Include p95/p99, provider fees, data egress, concurrency and model-server capacity.

**Are the data-handling and access boundaries correct?** New model calls may introduce a new third-party trust boundary.

**Can it be rolled back or bypassed safely?** A good design makes reranking an optional component behind a stable interface, not a hidden dependency that breaks the entire pipeline.

---

## 12. Exercises and assessment

### Exercise A — Reconstruct the rankings (required)

Open `fixtures/dataset.json`. For `q01`, manually trace the authorized first-stage candidates, the N=2 window and the N=3 window. Then compute which passages reach final k=2 for the strong score fixture. Explain why a window of two cannot recover the runbook.

**Evidence to submit:** a table of candidate IDs and ranks, followed by an explanation of the candidate-recall ceiling.

### Exercise B — Compare metrics (required)

Generate `results.json` with `python run_lab.py --output results.json`. Compare baseline and reranked MRR@2 for the dev and test splits. Identify the unanswerable query and explain why it is excluded from the MRR denominator.

**Evidence to submit:** a metric comparison table with sample sizes and a note about the synthetic-data limitation.

### Exercise C — Find a regression (required)

Switch to the `weak_reranker_scores` fixture. Inspect at least two dev queries where the returned ordering changes. Explain why the mean metric worsens and whether increasing N would fix the scoring error.

**Evidence to submit:** query-level evidence, not simply “the new score was lower.”

### Exercise D — Cost and latency trade-off (required)

Compute the illustrative budget for N=2, 3 and 5, then write a recommendation under these **hypothetical** constraints: reranking overhead must be at most 60 ms per request and the final context uses k=2. Explain why the simple budget model cannot prove an actual p95 latency target.

**Evidence to submit:** calculations, a chosen window or rejection, and at least two production measurements needed before rollout.

### Exercise E — Authorization invariant (required)

Locate the raw unauthorized document `b-private` in the fixture and show where it is excluded before reranking. Explain what changes are needed to move from this synthetic invariant to a real authenticated, multi-tenant API.

**Evidence to submit:** the relevant test name, its outcome and a brief explanation of the trust boundary.

### Exercise F — Real-model comparison (extension)

If local resources and access rules permit, install the optional dependency and run the real cross-encoder script. Replace the handcrafted score values with outputs from a pinned model across an appropriate dataset and measure both quality and actual request latency. Clearly label the model and environment.

**Evidence to submit:** a reproducible model version, hardware/runtime configuration, result tables and an explanation of any disagreement with the fixture rankings. **This extension is optional and not required to pass.**

### Knowledge check

1. Why can a reranker not fix an absent candidate?
2. What operational capability makes a bi-encoder appropriate for indexed retrieval?
3. Why are cross-encoders commonly used after a cheaper first-stage search?
4. What makes an `N=1, k=2` comparison unfair?
5. Which metric changes when the relevant result moves from position two to position one?
6. Why does a reranking score of 0.93 not mean a 93% probability of correctness?
7. What happens if a restricted document is transmitted to an external reranker before authorization filtering?
8. Why must the first-stage candidate list remain frozen in a paired ranking experiment?
9. How should a reranking timeout affect a strict evidence-quality policy?
10. What evidence would justify removing the reranker from a production architecture?

### Exit criteria

You pass this chapter when you can demonstrate:

- A verified, reproducible comparison of baseline and reranked lists with fixed top-k and stated denominators.
- A candidate-miss case that the reranker cannot rescue.
- A scorer-regression case where reranking makes quality worse.
- A transparent cost and latency budget distinguished from actual measurements.
- An authorization invariant enforced before candidate scoring.
- A justified keep/reject/investigate decision tied to observable evidence.

A complete decision memo should acknowledge what remains unknown. **Passing synthetic tests does not justify deploying a neural reranker.** The real production gate requires measured quality, latency and failure behavior with the actual model and trusted dataset.

---

## 13. Further reading and source map

### Supplied source (course transcript)

- `Production-RAG.txt`, approximately **[6:15:33–6:17:47]**: contextual retrieval discussion with an incidental mention of reranking and published improvement figures. The course's numerical claims are not treated as transferable benchmarks.
- `Production-RAG.txt`, approximately **[7:37:02–7:37:48]**: high-level account of RAG optimization techniques and reranking. The transcript does not provide a validated cross-encoder lab, so that material is a verified editorial extension.

### Official documentation reviewed (2026-11-24)

- **[ST-1]** Sentence Transformers, *Cross Encoder Usage* — architecture, scoring query–document pairs, reranking: https://www.sbert.net/docs/cross_encoder/usage/usage.html
- **[ST-2]** Sentence Transformers, *CrossEncoder model reference* — `predict`, `rank`, input and batch contracts: https://www.sbert.net/docs/package_reference/cross_encoder/model.html
- **[ST-3]** Sentence Transformers, *Retrieve & Re-Rank* — two-stage retrieval design: https://www.sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html
- **[ST-4]** Sentence Transformers, *Cross-Encoder Training Overview* — domain-specific behavior and evaluation caveats: https://www.sbert.net/docs/cross_encoder/training_overview.html
- **[CO-1]** Cohere, *Reranking Best Practices* — provider-dependent score interpretation and handling of long text: https://docs.cohere.com/docs/reranking-best-practices
- **[CO-2]** Cohere, *Rerank API reference* — reranking an existing candidate list: https://docs.cohere.com/reference/rerank

### Claims and verification boundaries

**Source-derived:** the original course treats reranking as one possible advanced RAG technique, sometimes paired with contextual retrieval.

**Externally verified:** cross-encoders jointly score input pairs, typically require per-candidate runtime work, and can rerank an existing retrieved set; model-specific score scales, truncation and API behavior must be checked against current documentation.

**Original synthetic lab:** all Atlas texts, labels, scores, MRR numbers and budget assumptions are invented educational data. They are not externally validated results about commercial or open-source models.

---

**Next in the guide:** M04/C03 — *Contextual Retrieval and Context Enrichment*, where we investigate a different improvement: preserving document-level meaning **before** indexing, rather than only reordering candidates **after** retrieval.
