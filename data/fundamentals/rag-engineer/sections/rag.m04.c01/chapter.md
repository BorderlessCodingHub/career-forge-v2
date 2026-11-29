---
id: rag.m04.c01
guide: production-rag
module: rag.m04
title: Hybrid Search and Reciprocal Rank Fusion
subtitle: Combine lexical and semantic ranked lists, then verify the result
level: intermediate
kind: implementation
priority: core
estimated_read_minutes: 30
estimated_lab_minutes: 35
prerequisites:
- rag.m02.c02
- rag.m02.c04
- rag.m03.c03
learning_objectives:
- Explain complementary lexical and semantic retrieval errors.
- Calculate and implement Reciprocal Rank Fusion over stable document ranks.
- Compare lexical, semantic, and fused rankings using the same labeled questions.
- Justify when the additional fusion complexity is warranted and when it fails.
source_topics:
- RAG-09
source_coverage: supported
verification_status: verified-concepts-with-primary-references
status: mapped
content_version: 1.0.0
reviewed_at: null
last_technical_check: 2026-11-23
language: en
editorial_stage: technically-tested-draft
source_frontmatter_status: pilot-for-review
lab_path: ../labs/rag.m04.c01/
lab_archive: ../lab-archives/rag.m04.c01.zip
source_original_sha256: 6675236b20c00a9cc9fbc38b57c24b693f5cdb7d073fe3a382dcffb13ac8d50f
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 2
study_guide_path: ../study-guides/rag.m04.c01.md
---

# Hybrid Search and Reciprocal Rank Fusion

> **Engineering question:** Can complementary retrievers improve ranking—and how do we know when they do?

Imagine you are developing a technical-documentation assistant. A user asks:

> “Show me the specifications for router **SQ7742X**.”

Your vector search retrieves a helpful-looking configuration guide. It discusses routers, networking, and wireless settings, but not **SQ7742X**. The answer may sound plausible while referencing the wrong product. This is a *retrieval* failure, not necessarily an LLM failure.

A lexical retriever that treats `SQ7742X` as a meaningful term can find the exact product. A semantic retriever is more useful when the same user asks “How can I enter my account?” and the document discusses “sign-in credentials.” Many real systems must support **both** query types.

This chapter builds a hybrid retrieval baseline using **BM25 + semantic retrieval + Reciprocal Rank Fusion (RRF)**. The goal is not to prove that hybrid search always wins. It is to make a defensible engineering decision from a fixed evaluation dataset.

## Learning objectives

After completing the chapter and laboratory, you should be able to:

1. Explain complementary lexical and semantic retrieval errors.
2. Calculate and implement Reciprocal Rank Fusion over stable document ranks.
3. Compare lexical, semantic, and fused rankings using the same labeled questions.
4. Justify when the additional fusion complexity is warranted and when it fails.

**Prerequisites:** lexical/BM25 search (`rag.m02.c02`), vector search (`rag.m02.c04`), and retrieval evaluation (`rag.m03.c03`). A quick understanding of embeddings is sufficient; this chapter does not train an embedding model.

---


> **Study route (pedagogical edition v1.2).** This chapter has 2 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why hybrid retrieval exists → Evaluation: define success before tuning | ~16 min |
| 2 | Engineering decisions and trade-offs → Sources and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 1. Why hybrid retrieval exists

> **Reading session 1/2 · ~16 min** — Why hybrid retrieval exists. Focus on the examples and confirm the stated limitation before continuing.

A retriever receives a query and returns a **ranked list of candidate documents**. Different retrievers represent relevance differently.

### Lexical retrieval: term matching with BM25

BM25 is a probabilistic lexical ranking method. In simplified terms, it rewards query terms present in a document, weights less common terms more strongly, accounts for repeated terms with saturation, and adjusts for document length.

For example:

- Query: `SQ7742X router specifications`
- Document A: `SQ7742X router technical specifications ...`
- Document B: `Router configuration and wireless setup guide ...`

Document A contains the rare identifier `SQ7742X`. Under a suitable tokenizer and index configuration, BM25 can strongly favor A.

**Strengths:** identifiers, error codes, exact names, domain vocabulary, and words that appear in both query and document.

**Limitations:** a query and its relevant document can use different vocabulary. `enter my account` and `sign-in portal` express a related intent with limited exact overlap. Tokenization, acronyms, spelling variation, and document fields can also affect ranking.

BM25 is more than a word-counting algorithm: its term-frequency saturation, inverse document frequency, and length normalization matter. But its relevance primarily depends on lexical evidence—not semantic understanding.

### Semantic retrieval: embedding similarity

A vector retriever encodes a query and documents into embedding vectors, searches a vector index, and orders candidates by a similarity or distance rule. This can connect paraphrases and related concepts.

**Strengths:** paraphrases, conceptually similar descriptions, and natural-language questions expressed differently from the stored text.

**Limitations:** a semantic match may not preserve exact identity. It can rank a document about **SQ7700** above a document about **SQ7742X** if the embedding signal mostly captures “router product specifications.” Whether this occurs depends on the model, dataset, chunking, and retrieval configuration; it is not an unavoidable behavior of all vector models.

**The key idea:** lexical and semantic retrieval often make *different* mistakes. Hybrid search can benefit from this complementarity if both sources produce useful candidates.

### Retrieval versus generation

The architecture is:

```text
                  user question
                        |
                query preparation
                        |
             +----------+----------+
             |                     |
       BM25 retriever       Vector retriever
       lexical ranking      semantic ranking
             |                     |
             +----------+----------+
                        |
           Reciprocal Rank Fusion
                        |
             top documents / chunks
                        |
             [optional reranker]
                        |
              prompt + citations
                        |
                  LLM answer
```

**RRF does not generate text, evaluate truth, or run an LLM.** It is a deterministic ranking algorithm. The optional reranker belongs to the next chapter.

---

## 2. The score-comparison problem

A BM25 search may return `12.8` as a document's relevance score. A vector search may return `0.78` from cosine similarity or a transformed distance score. Those numbers do not share a universal scale or interpretation.

Naively adding them is usually unsound:

```python
# Do not assume BM25 and vector scores are directly comparable.
combined_score = bm25_score + cosine_similarity
```

Raw-score fusion *can* be engineered using calibrated normalization, learned weights, or other methods. But if all we can trust is **the ordering** produced by each retriever, RRF offers a particularly simple baseline.

RRF asks:

> Where did each document rank in each candidate list?

It does not ask how large the original retriever score was.

---

## 3. How Reciprocal Rank Fusion works

Let `R` be the set of retrievers. For document `d`, the standard unweighted formula is:

\[
\operatorname{RRF}(d) = \sum_{r\in R,\,d\in r}\frac{1}{k+\operatorname{rank}_{r}(d)}
\]

Where:

- **`rank_r(d)`** is the document's **1-based** position in retriever `r`'s result list.
- **`k`**, called the *rank constant*, controls how strongly top positions matter. It is **not** the number of final results.
- A document **missing** from a retriever's candidate list contributes **zero** from that retriever.
- Contributions from all retrievers are summed and documents are sorted in descending fused score.

The original RRF paper studied `k = 60`, which remains a common baseline, **not** a universal optimum. Separate the parameters in code: `rank_constant=60`, `candidate_window=5`, and `top_k=3` have three different meanings.

### A calculation by hand

Suppose two retrievers return the following candidates:

| Document | BM25 rank | Vector rank | RRF contribution (`k=60`) |
|---|---:|---:|---:|
| `doc-A` | 1 | absent | `1/61 = 0.016393` |
| `doc-B` | 3 | 2 | `1/63 + 1/62 = 0.032002` |
| `doc-C` | absent | 1 | `1/61 = 0.016393` |

`doc-B` wins because it receives support from **both retrievers**, even though it is not number one in either list. That is RRF's characteristic behavior.

There is a subtle trade-off: agreement is not always correctness. Two retrievers can agree on the wrong document. A perfect exact-match result present in only one candidate list can be outranked by an irrelevant document appearing in both.

### Weighted RRF (optional extension)

A practical variant assigns a nonnegative weight `w_r` to each source:

\[
\operatorname{weightedRRF}(d) = \sum_{r\in R,\,d\in r}\frac{w_r}{k+\operatorname{rank}_{r}(d)}
\]

Weights can favor lexical retrieval for identifier-heavy queries or semantic retrieval for paraphrase-heavy workloads. They must be tuned on *development* queries, then validated on a separate held-out query set; otherwise they can simply overfit the examples you are inspecting.

**Note:** the unweighted formula above is the original baseline; weights are an engineering extension and provider support varies.

---

## 4. A minimal Python implementation

This snippet isolates the core algorithm. It expects that each retriever already produced a ranked list of **unique, stable document IDs** and that all results have already passed applicable authorization filters.

```python
from collections import defaultdict


def rrf(rankings: dict[str, list[str]], rank_constant: int = 60) -> list[str]:
    if rank_constant <= 0:
        raise ValueError("rank_constant must be positive")

    scores = defaultdict(float)
    for source, document_ids in rankings.items():
        if len(document_ids) != len(set(document_ids)):
            raise ValueError(f"duplicate ID in ranking {source}")
        for rank, doc_id in enumerate(document_ids, start=1):
            scores[doc_id] += 1.0 / (rank_constant + rank)

    return sorted(scores, key=lambda doc_id: (-scores[doc_id], doc_id))


bm25_ids = ["doc-A", "doc-B"]
vector_ids = ["doc-C", "doc-B"]
print(rrf({"bm25": bm25_ids, "vector": vector_ids}))
# ['doc-B', 'doc-A', 'doc-C']
```

Why these details matter:

- **Document IDs** prevent treating the same chunk returned by two systems as two different documents. Text equality is not a reliable identity key.
- **Duplicate detection** prevents accidental score inflation from the same retriever.
- **One-based rank** matches the RRF formula; starting at zero changes scores.
- **Explicit sorting** gives deterministic output. The alphabetical tie-breaker is only for reproducibility; it does not mean one tied document is more relevant.
- **No raw-score normalization** is needed because RRF consumes ranks.

The companion lab adds a small BM25 implementation, per-source contribution tracing, weighted RRF, toy relevance judgments, metrics, and unit tests.

### What the example does not include

The **standalone lab does not run an embedding model**. Instead, it provides clearly labeled, **precomputed semantic ranked lists**. The RRF calculations are real, but the semantic candidate lists are controlled fixtures. This design makes the lab fast, offline, free, and deterministic while keeping its claims limited.

For a live system, replace only the semantic fixture provider with the ranked output of an actual embedding/vector service. Do not reimplement fusion logic inside every provider.

---

## 5. Worked comparison: what changes after fusion?

The lab includes a synthetic collection of technical documentation and seven curated queries. Two representative examples reveal what RRF helps with—and where it can fail.

### Case A — exact product code

**Query:** `SQ7742X router specifications`  
**Relevant document:** `d01`

| Retriever | Top 3 IDs | First relevant rank |
|---|---|---:|
| BM25 | `d01, d02, d03` | 1 |
| Semantic fixture | `d03, d01, d02` | 2 |
| RRF | `d01, d03, d02` | 1 |

Here BM25 already had the best first result. RRF retains that advantage; it does not produce a better top-1 result than BM25.

For `d01`, with BM25 rank 1 and semantic rank 2, the fusion score is:

\[
\frac{1}{61}+\frac{1}{62}\approx 0.032522.
\]

A production decision from this example alone would be **keep BM25 as the baseline** until broader evaluations show that adding semantic retrieval is worth its overhead.

### Case B — a disagreement that RRF does not fix

**Query:** `SQ7700 product specification`  
**Relevant document:** `d02`

| Retriever | Top 3 IDs | First relevant rank |
|---|---|---:|
| BM25 | `d02` | 1 |
| Semantic fixture | `d01, d03, d07` | Not in top 3 |
| RRF | `d01, d02, d03` | 2 |

Both `d01` (wrong SKU, semantic rank 1) and `d02` (correct SKU, BM25 rank 1) receive exactly `1/61`. The teaching implementation breaks this tie alphabetically, putting the **wrong** result first.

This example exposes an important principle: **RRF cannot guarantee that exact identifier matches stay above merely related documents.** It may require improved candidate generation, a rule for verified identifiers, a constrained search, or a specialized downstream reranking policy. Any such adjustment needs its own evaluation.

### What the seven synthetic queries show

The lab computes these **actual outputs for the provided toy fixtures**, with final `top_k=3`, candidate window `5`, equal weights, and RRF rank constant `60`:

| Strategy | Mean Recall@3 | MRR@3 |
|---|---:|---:|
| BM25 | 0.929 | 0.929 |
| Semantic fixture | 0.857 | 0.548 |
| Hybrid RRF | 1.000 | 0.857 |

**Interpretation:** in these seven curated cases, hybrid improves recall over BM25 but has **worse MRR**. The relevant information is more consistently present in the top three, yet the first relevant document is sometimes ranked lower.

This is **not a benchmark of real embeddings** or evidence that hybrid generally improves RAG performance. The semantic results were supplied as fixtures, and the query set is intentionally tiny. The numbers demonstrate *how to evaluate a comparison*, not what all production systems should deploy.

---

## 6. Evaluation: define success before tuning

A retrieval experiment needs three elements:

1. **A fixed query set** representative of real usage: exact identifiers, natural-language paraphrases, error messages, mixed queries, and known difficult cases.
2. **Relevance judgments (`qrels`)** identifying which document or chunk IDs are acceptable for each query. These should be labeled or reviewed independently of the system being compared.
3. **The same retrieval/evaluation protocol** for all strategies: same authorized corpus, index snapshot, query set, candidate limits where appropriate, metric definitions, and final output `K`.

For a query with set of relevant documents `G_q` and top-`K` retrieved IDs `R_q[:K]`:

\[
\operatorname{Recall@K}(q)=\frac{|G_q\cap R_q[:K]|}{|G_q|}
\]

**Recall@K** measures how much of the known relevant set was retrieved. If both `d10` and `d11` are relevant but only one appears in the top three, Recall@3 is `1/2 = 0.5`.

For the same query:

\[
\operatorname{RR@K}(q)=\begin{cases}
1/\text{rank of first relevant result},&\text{if one appears in top K}\\
0,&\text{otherwise.}
\end{cases}
\]

**MRR@K** is the mean reciprocal rank across queries. It prioritizes placing the *first* relevant result early. Both metrics are useful, and they can disagree.

For ranked lists with graded relevance, **nDCG@K** is another useful metric, discussed more thoroughly in the evaluation guide. For this lab, binary relevance judgments are sufficient.

### Design a legitimate experiment

A future real-vector experiment should:

- Hold the corpus, chunking strategy, embedding model, query set, and relevance judgments fixed.
- Run BM25-only, vector-only, and BM25+vector RRF; collect per-query outcomes.
- Track retrieval latency and infrastructure/API costs separately from quality.
- Evaluate query-type slices: product codes, paraphrases, acronyms, error codes, and mixed intent.
- Tune fusion weights and candidate windows only on a development split; confirm conclusions on held-out queries.
- Record the versions and settings of indexes, tokenizers, embedding models, and retrieval software.

A larger score on seven designed examples is not statistical evidence. Report uncertainty and important failure cases rather than overpromising.

---


> **Pause & retrieve:** Why should BM25 and embedding scores not be averaged without calibration?

## 7. Engineering decisions and trade-offs

> **Reading session 2/2 · ~15 min** — Engineering decisions and trade-offs. Focus on the examples and confirm the stated limitation before continuing.

| Approach | Choose when | Trade-off / warning |
|---|---|---|
| BM25-only | Queries depend on exact identifiers or well-matched terminology | Can miss paraphrases and related concepts |
| Vector-only | Queries are largely natural-language and semantically varied | May confuse closely related but distinct entities or identifiers |
| Hybrid with unweighted RRF | Both retrievers contribute valuable but differently ranked results | More orchestration, candidate management, and possible rank conflicts |
| Weighted RRF | Validated query segments justify preference for one retriever | Weights can overfit and are provider-specific |
| Score-based fusion | Calibrated scores contain meaningful information beyond rank | Requires careful normalization/calibration |
| Hybrid + reranker | Higher quality is worth second-stage inference and latency | Additional complexity and compute; evaluate separately |

**Decision rule:** prefer the least complex solution that meets the defined quality, cost, and latency requirements. Hybrid retrieval is an option to validate—not a mandatory feature of every production RAG system.

### Candidate windows versus final top-K

If BM25 returns 10 candidates and vector search returns 10, RRF can fuse up to 20 distinct documents (fewer if there is overlap). The final answer may use only the top 3.

A relevant document excluded from **both** source candidate windows cannot be recovered by RRF. Increasing candidate windows may improve coverage, but it also increases downstream processing and can change rankings. It must be measured.

In a production service, remember that `K` can refer to several unrelated settings: ANN neighborhood size, per-source candidate window, RRF rank constant, reranking limit, and final context-document count. Use unambiguous names in code and dashboards.

---

## 8. Production considerations

**A. Identity and authorization.** Use stable chunk/document IDs shared by retrievers. Enforce permissions **before documents become visible to fusion or generation**. Post-filtering alone can leak restricted candidate metadata, alter rankings unexpectedly, and reduce coverage. Validate tenant scope and document access at every relevant layer. The teaching lab contains no authorization model and must not be deployed as a multi-tenant service.

**B. Index synchronization.** Lexical and vector indexes can become inconsistent after document updates. Track document versions, timestamps, deletion propagation, and ingestion failures. An identifier referring to an old chunk is not equivalent to the updated one.

**C. Incremental updates.** The *small in-memory BM25 demonstration* rebuilds its statistics when re-created. That does **not** imply BM25 inherently requires a full rebuild for every new document: search engines such as Elasticsearch/OpenSearch support incremental indexing. Avoid treating a library-specific limitation as an algorithmic law.

**D. Parallel execution and latency.** Two retrievers can often run concurrently, but latency depends on the slowest branch plus fusion, networking, and any later reranking. Measure source-specific p50/p95, timeouts, and total request time. Define a fallback if one retriever fails; do not silently claim the system delivered full hybrid quality.

**E. Failure attribution.** Log a trace or event with request ID, sanitized query category, retriever names and versions, candidate counts, rank lists/IDs where permitted, fused ranks, relevant time budgets, and fallback status. Avoid logging private document content by default.

**F. Score interpretation.** An RRF score is **not** a probability of relevance, a confidence score, or a calibrated quality score. It is useful for ordering within a fused set—not for automatic global thresholds across queries without validation.

**G. Production alternatives.** Elasticsearch, Azure AI Search and OpenSearch offer native approaches to hybrid ranking, including RRF support. Check provider/version details before copying examples, and consider native fusion rather than creating an application-layer service with unnecessary complexity.

### Common failure patterns

| Symptom | Likely cause | First investigation |
|---|---|---|
| Correct document never appears | Missing from both candidate lists | Query-specific candidate recall, filters, tokenization, indexing |
| Wrong SKU outranks exact match | Similar semantic result gains fusion support or tie | Inspect source ranks and exact-match constraints |
| Lots of duplicate chunks | Inconsistent IDs or deduplication | Canonical IDs and source document/chunk mapping |
| Quality gets worse after increasing candidate count | More noise enters RRF | Per-query rank changes and `candidate_window` sweep |
| Good quality offline, poor live results | Different index versions, data, ACL filters or distribution | Experiment reproducibility and trace comparison |
| Slow requests after hybrid rollout | A slow retrieval branch, ANN cost or reranking | Per-branch latency and timeout/fallback policy |

---

## 9. Hands-on laboratory

**Lab:** Retrieval Optimization Experiment — Hybrid Search (Part 1)  
**Artifact:** `career-forge-rag-m04-c01-lab.zip`  
**Requirements:** Python 3.10+, no pip packages, no network, no GPU, no API key.

The archive includes a teaching BM25 index, seven synthetic queries, documented precomputed semantic rankings, a tested RRF implementation, Recall@K/MRR@K, a CLI, and unit tests.

Run these commands after extracting the archive:

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

Suggested experiments:

```bash
# Focus on the top document instead of the top three.
python run_lab.py --top-k 1

# Change the rank constant; explain how rank-position contributions change.
python run_lab.py --rrf-k 5

# Give lexical retrieval twice the weight of the semantic fixture.
python run_lab.py --bm25-weight 2.0 --semantic-weight 1.0
```

### Lab tasks

**Task 1 — Establish a baseline.** Record per-query top-three rankings and macro Recall@3/MRR@3 for all three strategies. Describe cases where BM25 already solves the problem.

**Task 2 — Explain a failure.** Inspect `SQ7700 product specification`: identify the relevant document, why the semantic fixture ranks a wrong SKU, and why a tie occurs during fusion. Explain how a real application would avoid relying on alphabetical tie-breaking to protect exact matches.

**Task 3 — Change one variable.** Before changing `rrf-k`, weights, or candidate window, write a hypothesis. Run the experiment, record the results, and identify whether recall and MRR moved in the same direction.

**Task 4 — Design an upgrade.** Propose how to replace semantic fixtures with a real embedding/vector retriever while keeping stable IDs, authorization, evaluation judgments, and the fusion interface unchanged. Explain which measurements are missing from this offline lab.

### Submission evidence and grading (20 points)

| Criterion | Points |
|---|---:|
| Correct explanation of lexical, semantic, and hybrid mechanisms | 4 |
| Reproducible baseline with correct metric interpretation | 5 |
| Root-cause diagnosis of at least one ranking failure | 5 |
| Controlled change with a hypothesis and evidence | 4 |
| Accurate statement of limitations and next steps | 2 |

**Pass:** 15/20, including a valid explanation that the semantic fixtures are not live vector retrieval or evidence of generalized quality improvement.

---

## 10. Knowledge check

Answer in your own words *before* looking at the guidance below.

1. **Mechanism:** Why is adding a BM25 score to cosine similarity usually less defensible than combining the ranks produced by each system?
2. **Calculation:** If one document is ranked third by BM25 and second by vector search, what is its unweighted RRF score with `k=60`? What happens if it is absent from the vector list?
3. **Diagnosis:** A document with the exact product identifier is first in BM25 but second in hybrid results. Is the fusion implementation necessarily broken? Describe two plausible explanations.
4. **Decision:** You have a vector-only retriever that already meets relevance and latency targets. Should you deploy hybrid search immediately? What evidence would change your answer?

**Self-check guidance**

- 1: BM25 and vector scores may have incompatible scales and meanings; RRF requires only ranks.
- 2: `1/63 + 1/62 ≈ 0.032002`; absent from vector → `1/63 ≈ 0.015873`.
- 3: The correct document may receive support from only one list, while another appears in both; equal RRF scores can also be broken by a non-relevance tie rule.
- 4: Not automatically. First show an unmet requirement or a measured improvement on representative held-out queries that justifies the additional complexity, cost, and latency.

---

## 11. Key takeaways

- Lexical and vector retrieval use different relevance signals and can fail on different query types.
- RRF fuses **ranked lists**, not raw scores or model predictions.
- Documents found by multiple retrievers often rise in the fused ranking, but agreement can be wrong.
- **Recall@K and MRR@K can disagree**; inspect both overall and per query.
- The best architecture is the simplest one that meets the measured product requirements.
- Authorization, index consistency, and candidate selection matter at least as much as a clever fusion formula.

**Next chapter:** `rag.m04.c02` — *Reranking and Cross-Encoder Trade-offs*. Reranking is a distinct stage that can score candidate relevance more directly, usually at additional inference cost.

---

## Sources and further reading

### Primary research and documentation (S1)

1. Gordon V. Cormack, Charles L. A. Clarke & Stefan Büttcher (2009). [Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods](https://research.google/pubs/reciprocal-rank-fusion-outperforms-condorcet-and-individual-rank-learning-methods/). Original RRF proposal.
2. [Elasticsearch — Reciprocal Rank Fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion). Formula, rank constant, candidate windows and API behavior.
3. [Microsoft Azure AI Search — Hybrid Search Scoring (RRF)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking). Combining text and vector result sets.
4. [OpenSearch — Hybrid Search](https://docs.opensearch.org/latest/vector-search/ai-search/hybrid-search/). Rank-based fusion compared to score normalization and combination.
5. [BEIR — Available Evaluation Metrics](https://github.com/beir-cellar/beir/wiki/Metrics-available). Common evaluation metrics for information retrieval.

### User-provided starting material (S3)

- `Production-RAG.txt`, approximately **1:54–2:13**, especially the demonstrations of identifier failures, BM25 vs vector retrieval, hybrid pipelines, and rank fusion. The explanatory text, calculation, implementation, evaluation fixtures, and cautions here are newly authored and independently checked against the primary references above.

### Scope and caveats

- The synthetic lab reports no real vector model performance, and its timings should not be interpreted as production benchmarks.
- Provider examples and APIs may change; verify the version you deploy.
- Internal editorial status: **pilot for technical/pedagogical review**, not yet publication-approved.
