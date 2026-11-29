---
id: rag.m02.c02
guide: production-rag
module: rag.m02
title: Semantic Search and Score Interpretation
subtitle: Rank candidates without confusing closeness with correctness
level: intermediate
kind: implementation
priority: core
estimated_read_minutes: 34
estimated_lab_minutes: 50
prerequisites:
- rag.m02.c01
learning_objectives:
- Implement top-k vector retrieval with explicit distance, similarity, and encoder contracts.
- Interpret numerical scores without confusing similarity with task relevance or confidence.
- Diagnose high-scoring incorrect results and evaluate ranking and no-answer cases.
- Explain threshold, authorization, provenance, and monitoring trade-offs.
source_topics:
- RAG-06
source_coverage: supported
verification_status: transcript-checked-official-documentation-reviewed-stdlib-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m02.c02/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m02.c02.zip
source_original_sha256: 81c5e9757e5723d29edc766c82dc73dffd69cde6e870cc31d3162e4c333aad04
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m02.c02.md
---

# Semantic Search and Score Interpretation

> **Engineering question:** When a vector search returns a document with a score of 0.99, what exactly have we learned—and what are we still unable to conclude?

The Orion technical documentation assistant has progressed beyond a notebook demonstration. It now has stable source identities, stored vector representations, and a repeatable index. An engineer asks:

**“How do I restore the API service after an outage?”**

The assistant retrieves a post-incident review with a cosine similarity of **0.9997**. The review is clearly *about* the outage. But it contains a timeline and lessons learned, **not the recovery procedure**. The actual runbook ranks second, with a lower similarity of **0.9759**.

The top result is similar. It is not adequate evidence for the task.

Later, someone asks: **“What is the record retention period?”** The index has no retention policy. Yet the vector search still returns a deployment checklist with a similarity near 1.0, because of the deliberately flawed representation supplied in our teaching fixture.

That gives us this chapter's central distinction:

**Vector similarity estimates proximity in a particular representation space. Relevance and answer correctness are judgments about a user's actual information need, available evidence, and operational context.**

High similarity alone does not establish relevance, factual correctness, authorization, or confidence. It does not imply that the database contains the requested information.

This chapter turns a persisted vector collection into an **interpretable retrieval system**. It teaches the score contract, deterministic top-k ranking, unit and metric traps, relevance inspection, and simple tests that detect retrieval regressions before an LLM is even involved.

**Scope boundary:** The required lab performs genuine cosine mathematics, sorting, thresholding, source identification, and evaluation. Its four-dimensional document and query vectors are **hand-authored synthetic fixtures**, *not neural embeddings*. They make failure cases and numeric expectations reproducible. A separate optional example uses an actual Sentence Transformers embedding model, but it requires an external download and is **not included in the tested core results**. No LLM generation, ANN benchmark, production vector database, or learned probability calibration is implemented.

---

## 1. Learning objectives and prerequisites

When you finish this chapter, you should be able to:

1. Implement top-k vector retrieval with explicit distance, similarity, and encoder contracts.
2. Interpret numerical scores without confusing similarity with task relevance or confidence.
3. Diagnose high-scoring incorrect results and evaluate ranking and no-answer cases.
4. Explain threshold, authorization, provenance, and monitoring trade-offs.

**Prerequisite:** `rag.m02.c01 — Vector Indexes, Metadata and Persistence`, including vector-record identity, cosine calculations, encoder consistency, and metadata. You should also be comfortable with Python functions, a few unit tests, and reading JSON fixtures.

**Assessment artifact:** the `career-forge-rag-m02-c02-lab/` project. Submit its CLI report, green unit tests, three explained query outcomes, and an evidence-based decision note. Do not claim that the synthetic vectors validate the quality of a real neural embedding model.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | The actual task of retrieval → Mechanics of deterministic top-k retrieval | ~15 min |
| 2 | Worked example: three outcomes from the same index → Practical lab — inspect the score contract | ~15 min |
| 3 | Engineering decisions and production trade-offs → Source provenance and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. The actual task of retrieval

> **Reading session 1/3 · ~15 min** — The actual task of retrieval. Focus on the examples and confirm the stated limitation before continuing.

### 2.1 Search is candidate selection, not proof

A **retriever** takes an information need and returns possible sources. A **generator** may later use retrieved passages as context, but those are separate steps:

```text
INDEXING (already completed in previous chapters)

source text -> parsed chunks -> encoder -> indexed vectors + IDs + provenance

QUERY TIME (this chapter)

user question -> compatible query encoder -> query vector
                                             |
                                             v
                             search allowed indexed candidates
                                             |
                                             v
                                score / order / top-k
                                             |
                                             v
                        returned text + source IDs + score metadata
                                             |
                                             v
                         evaluate, inspect, or build an answer
```

Two details matter. First, the vector index identifies candidates; the **source text** is what a downstream text-based generator ordinarily receives as evidence. We do not assume that the LLM receives a list of raw embedding vectors and somehow reads the documentation from them. Second, retrieval does not validate the meaning of a candidate against the entire user task.

For a procedural request, a postmortem can be topically close yet operationally wrong. For an identifier-specific request, a helpful-looking article can omit the exact identifier. For a time-sensitive request, an otherwise relevant source can be obsolete.

### 2.2 Exact top-k means “best in this candidate set”

Suppose an index contains four vectors. A query ranks them 1 through 4 by cosine similarity. With `k=2`, the retriever returns the first two. **Top-k is relative to the items searched.** If no relevant document is available, top-k still returns items unless a filter or explicit abstention decision removes them.

The output should contain, at minimum:

| Field | Purpose |
|---|---|
| `document_id` | Stable identity of the retrieved chunk or record |
| `source_id` | Traceable origin for inspection or citation |
| `score.value` | Numeric value from a declared metric |
| `score.metric` | What was measured—e.g., cosine similarity |
| `score.direction` | Whether larger or smaller is preferable |
| `rank` | Position in the returned results |
| `encoder_version` | Record/query representation compatibility; may belong to the result metadata or index contract |

Without the metric and direction, a number such as `0.72` is ambiguous. Without provenance, even a perfect ranking offers little evidence that the application could cite or audit.

## 3. What a score measures

### 3.1 Cosine similarity

For two nonzero vectors \(\mathbf{q}\) and \(\mathbf{d}\):

\[
\operatorname{cosine}(\mathbf{q},\mathbf{d}) =
\frac{\mathbf{q}\cdot\mathbf{d}}{\lVert\mathbf{q}\rVert\lVert\mathbf{d}\rVert}.
\]

The mathematical range is **−1 to +1**. A larger number means the two vectors point in more similar directions. It does not mean their source passages are more truthful or that the query has a certain probability of being answered.

Consider a query vector \([1,0]\):

| Candidate vector | Cosine similarity | Interpretation within this toy space |
|---|---:|---|
| \([1,0]\) | 1.0 | Same direction |
| \([1,1]\) | Approximately 0.7071 | Partly aligned |
| \([0,1]\) | 0.0 | Orthogonal |
| \([-1,0]\) | −1.0 | Opposite direction |

A cosine value of **0.92 is not “92% likely to be the correct document.”** A 0.92 on one embedding model, corpus, and preprocessing pipeline need not be comparable to a 0.92 on another.

### 3.2 Cosine distance

One common distance definition is:

\[
\operatorname{cosine\_distance}=1-\operatorname{cosine\_similarity}.
\]

Here, **smaller is closer**. Identical directions give distance 0; orthogonal directions give distance 1. The transformation preserves the ordering when one system sorts similarity descending and the other sorts distance ascending.

Example:

| Document | Cosine similarity ↑ | Cosine distance ↓ |
|---|---:|---:|
| A | 0.90 | 0.10 |
| B | 0.75 | 0.25 |
| C | 0.20 | 0.80 |

**A remains first** in either ordering. But a threshold must be translated: `similarity >= 0.80` corresponds to `cosine_distance <= 0.20` under this definition. Reversing a comparator would silently change the behavior of the retrieval system.

This is a **specific mathematical conversion**, not a universal converter between all scores. Other products can expose Euclidean distance, inner product, relevance transformations, reranker values, or proprietary composite scores.

### 3.3 Dot product and Euclidean distance

The **dot product** of vectors is:

\[
\mathbf{q}\cdot\mathbf{d}=\sum_i q_id_i.
\]

Unlike cosine similarity, a raw dot product can increase when a vector's length increases. Dot product and cosine produce the same ranking **if all compared vectors have the appropriate unit-length normalization** (for a fixed query). Without that guarantee, do not swap metrics casually.

**Euclidean distance** is the straight-line distance between points:

\[
\lVert\mathbf{q}-\mathbf{d}\rVert_2 =
\sqrt{\sum_i(q_i-d_i)^2}.
\]

For unit-normalized query and document vectors, squared Euclidean distance and cosine similarity are connected by \(\lVert q-d\rVert_2^2=2-2\cos(q,d)\). This is why normalized embeddings can yield identical nearest-neighbor ordering under those two metrics. The equivalence depends on the assumptions; it is not true for every representation configuration.

### 3.4 What vendors actually expose

Do not memorize a single rule such as “search scores should be close to 1.” Inspect the database or wrapper contract.

| Interface / metric | What to inspect | General sort direction |
|---|---|---|
| Our lab `cosine_similarity` | Raw cosine, −1 to +1 | Larger is closer |
| pgvector `<=>` | Cosine **distance**; `1 - distance` gives cosine similarity | Smaller distance is closer |
| pgvector `<#>` | Negative inner product for ascending index scans | Smaller returned negative value corresponds to larger inner product |
| Qdrant cosine query | Similarity-like `score` for cosine; metric configuration matters | Inspect configured metric and API documentation |
| Weaviate `distance` | The configured distance metric; may also expose other presentation fields | Smaller distance is closer |
| A reranker | Usually a distinct model and score semantics | Must inspect that reranker's documented behavior |

**Verified primary references:** pgvector's official README documents the `<=>` operator and conversion to cosine similarity. Qdrant's search documentation defines configurable vector distance metrics and score thresholds. Weaviate documents its distance conventions. See *Further reading*.

The original instructional transcript distinguishes distances from similarity scores around **1:17:10–1:21:17**. That distinction is valuable. Its casual discussion of converting distances to “similarity” should **not** be interpreted as permission to apply one arbitrary formula to every vendor score. A mathematically monotone re-expression may preserve ordering without producing a calibrated probability, or even matching a vendor's documented similarity definition.

### 3.5 The 0-to-1 formatting trap

It is easy to display cosine on a convenient scale:

\[
\operatorname{display\_score}=\frac{1+\operatorname{cosine}}{2}.
\]

The result is bounded between 0 and 1. This is useful for a chart—but it is **not model calibration**. A transformed 0.95 remains only a transformed similarity value. Calibration requires a defined event (e.g., “retrieved chunk satisfies this question”), labeled evaluation data, an appropriate calibration technique, and validation on separate samples.

## 4. Mechanics of deterministic top-k retrieval

A correct teaching implementation must make its assumptions visible.

```text
query vector + encoder contract + scope
                |
                v
validate finite nonzero vector and dimension
                |
                v
check all candidate records use compatible encoders
                |
                v
apply trusted candidate restrictions *before* scoring
                |
                v
compute exact cosine for each allowed record
                |
                v
apply any numeric similarity threshold
                |
                v
sort by (-similarity, stable_document_id)
                |
                v
return first k with metric, direction and source_id
```

Our reference implementation uses an exact scan over a tiny synthetic corpus. It also has simple scope checks to illustrate why unrestricted corpus mixing is unsafe. **These checks are not authentication or authorization.** In a real application, an authenticated and authorized service must establish the user's allowed scope, and filtering semantics must be tested against the chosen database's implementation.

The following snippet represents the key mechanism (the full validated implementation lives in `semantic_search/core.py`):

```python
scored = []
for doc in documents:
    if doc.scope != query.scope:
        continue
    similarity = cosine(query.vector, doc.vector)
    scored.append((similarity, doc.id, doc))

scored.sort(key=lambda row: (-row[0], row[1]))
top_k = scored[:k]
```

A few design choices are deliberate:

- **Stable tie-breaking.** Two documents with equal scores sort by ID; repeated runs produce the same ordering.
- **Typed score metadata.** We label the value `cosine_similarity`, with `higher_is_closer`. The result is not called `confidence`.
- **Representation checks.** Mixed encoder IDs/versions and incompatible dimensions fail loudly rather than returning nonsense rankings.
- **Finite nonzero vectors.** Cosine is undefined for a zero vector; NaN and infinity can corrupt ordering.
- **Source identity.** The rank is useful only if the passage can be traced to its source and revision.
- **Candidate restrictions.** Scope must be applied before exposing results or building a prompt; client-provided `scope` is insufficient in a production authorization design.

There is intentionally no neural embedding model or database SDK behind this code. The implementation tests retrieval contracts, not the representation quality of an embedding encoder.


> **Pause & retrieve:** Why is cosine similarity not the probability that an answer is correct?

## 5. Worked example: three outcomes from the same index

> **Reading session 2/3 · ~15 min** — Worked example: three outcomes from the same index. Focus on the examples and confirm the stated limitation before continuing.

The lab's fictional Orion corpus contains seven documents and five queries. Each document has a **hand-authored four-dimensional vector**. For readability, the axes roughly correspond to incident response, billing, access, and deployment. This simplification is for the teaching fixture; it must not be presented as how real dense neural embeddings organize their dimensions.

### 5.1 Query A — High-scoring but task-incorrect result

> “How do I restore service after an outage?”

The run produces:

| Rank | Document | Cosine similarity | Labeled relevant? |
|---|---|---:|---|
| 1 | `doc-postmortem` | 0.9997 | No |
| 2 | `doc-restore` | 0.9759 | **Yes** |
| 3 | `doc-escalation` | 0.9156 | No |

Why is rank 1 wrong? The user asks for a **procedure**. The postmortem recounts past events and does not contain restoration steps. The second hit supplies the rollback and health-check runbook.

The first document has the highest cosine in the fixture. That makes its ranking mathematically consistent but **not operationally useful** for this question.

**Diagnostic:** `irrelevant_top_despite_evidence`.

**Engineering response:** inspect the passage and the question's task, define appropriate relevance labels, and consider reranking, better chunking, a better encoder, or query-specific retrieval changes *only after measuring them*. Raising a threshold is unlikely to fix this error: a higher minimum score can preserve the wrong first hit while excluding the useful second hit.

### 5.2 Query B — Correct top result

> “Where can I get an invoice?”

The top candidate is `doc-invoice`, with cosine similarity approximately **0.9998**, and the synthetic relevance label says it contains the required answer.

**Diagnostic:** `reference_relevant_top`.

A correct top result is encouraging. It does not imply perfect performance on unseen queries, ambiguous requests, or data from other organizations. A real deployment still needs a representative evaluation set and correct permissions.

### 5.3 Query C — No answer, but an excellent-looking match

> “What is the record retention period?”

The corpus contains **no retention policy**. In the synthetic fixture, the query vector is deliberately aligned with an unrelated deployment checklist. The top candidate is `doc-deploy` with cosine approximately **0.9997**, but the labeled set of relevant documents is empty.

**Diagnostic:** `false_positive_for_no_answer`.

This scenario demonstrates two linked limitations:

1. Exact nearest-neighbor ranking returns the best candidate *among those available*, even when they all fail to answer the question.
2. A representation can be misleading. A very high numerical similarity does not prove that the underlying text supports a particular claim.

In a real application, possible safeguards include explicit evidence checks, answerability evaluation, and abstention paths. A numeric threshold can be a useful first filter, but it is not sufficient on its own.

The deliberately identical query direction for this no-answer case is an **editorial counterexample**, not a claim that a specific neural embedding model will map retention questions to deployment documents in this way.

## 6. Top-k, thresholds, and the precision/coverage tension

### 6.1 What a threshold actually does

A threshold is a rule such as:

```python
accept = cosine_similarity >= threshold
```

That rule can filter low-scoring candidates. It does **not** certify the remaining candidates as relevant. Many queries have different natural similarity distributions. Different embedding models, datasets, chunking strategies, and preprocessing choices alter their score distributions. A value chosen from a toy example should never be promoted to a universal production default.

Our lab sweeps four settings over five labeled queries:

| Minimum cosine | Recall@3 on answerable queries | MRR@3 on answerable queries | False-positive rate on no-answer queries |
|---|---:|---:|---:|
| None | 1.00 | 0.875 | 1.00 |
| 0.80 | 1.00 | 0.875 | 1.00 |
| 0.95 | 1.00 | 0.875 | 1.00 |
| 0.99 | 0.75 | 0.750 | 1.00 |

**Interpretation:** At 0.99, the retrieval system loses the genuinely useful recovery runbook (cosine approximately 0.9759), but it retains the incorrectly high-scoring postmortem and the false match for the retention question. A stricter threshold reduces useful evidence without solving the no-answer failure.

This is not proof that thresholds are always harmful. It is proof that **threshold selection must be evaluated against the errors you actually need to prevent**.

### 6.2 What these metrics measure here

For this lab:

- **Recall@k:** for each *answerable* query, the fraction of its labeled relevant documents appearing in the first k results, averaged over answerable queries.
- **MRR@k:** for each *answerable* query, reciprocal of the rank of the first labeled relevant result, averaged over answerable queries. If there is no relevant hit in the top k, its contribution is zero.
- **No-answer false-positive rate:** among queries labeled as having no relevant documents, the fraction for which the retriever returns at least one candidate.

These metrics measure different properties. Recall@3 can be perfect even when the first hit is wrong. MRR@3 penalizes the delay to the first relevant hit. A no-answer false-positive rate reveals a weakness that is otherwise hidden by evaluating only answerable queries.

**Limitations of the experiment:** five manually selected questions, one no-answer example, hand-authored vector values, and editorial relevance labels. There are no confidence intervals or generalization claims. The evaluator measures the fixture that was provided; it does not validate the labels against independent human assessors.

### 6.3 Choosing thresholds for a real service

A reasonable workflow is:

1. Define the failure you want to limit: irrelevant context, unsupported answers, latency, exposure of restricted content, or cost.
2. Build a labeled dataset covering ordinary, ambiguous, identifier-heavy, adversarially phrased, outdated, and **unanswerable** queries.
3. Freeze the encoder, chunking, corpus snapshot, metric, and retrieval configuration for each experiment.
4. Inspect score distributions **separately for relevant and nonrelevant hits**. Look for overlap rather than assuming a clean boundary.
5. Sweep candidate thresholds and `k` values. Measure coverage, ranking quality, false-positive behavior, query latency, and costs.
6. Choose an operating point based on the product's risk tolerance; validate it on held-out queries and monitor drift after deployment.
7. Treat passage verification and answerability checks as separate controls. A threshold is not an authorization rule or a factuality guarantee.

If you later build a statistical model that estimates the probability of a defined relevance event, call it *calibrated* only after suitable training and held-out validation. The raw cosine score itself is not such a model.

## 7. Practical lab — inspect the score contract

### 7.1 Requirements

Python **3.10 or newer**. No third-party dependencies, accounts, API keys, model downloads, or GPU are needed for the **required** tasks.

After extracting the lab ZIP:

```bash
cd career-forge-rag-m02-c02-lab
python run_lab.py
python -m unittest discover -s tests -v
```

The first command prints the top three candidates for all five queries, both cosine similarity and the corresponding `pgvector` cosine-distance convention, and an offline diagnostic label. The second runs the unit-test suite.

The lab contains:

```text
career-forge-rag-m02-c02-lab/
  README.md
  fixtures/corpus.json             # Hand-authored 4D vectors and human labels
  semantic_search/__init__.py
  semantic_search/core.py           # Scoring, retrieval contracts, metrics
  run_lab.py                        # Reproducible report
  optional_neural.py                # Optional actual neural encoder; not core-tested
  tests/test_core.py
```

### 7.2 Inspect one score from end to end

The key score conversion in the lab is:

```python
similarity = cosine(query.vector, document.vector)
pgvector_cosine_distance = 1.0 - similarity
```

For the relevant recovery runbook the lab prints approximately:

```text
#2 doc-restore      cosine=0.9759 pgvector_distance=0.0241 relevant=True
```

The ranking follows **descending cosine**. The distance value is a deterministic transformation for demonstration; the lab is **not actually querying pgvector**. Do not mistake this computed value for a live database response.

The result carries a labeled `relevant` field only because the lab performs offline evaluation against known reference labels. In production, relevance is *not* a field the search service can simply know without additional evaluation or feedback.

### 7.3 Change one dimension and predict the outcome

Open `fixtures/corpus.json`. Modify the `doc-restore` vector so that it points closer to the incident-response axis, then run the demo again.

Before executing, predict:

- Which candidate should move to first place?
- Will Recall@3 necessarily change?
- Will MRR@3 improve if the useful runbook becomes rank 1?
- Does this edit prove that a trained embedding encoder has improved?

The last answer is **no**. You manually changed the representation. That can illustrate a mechanism, but measuring an encoder improvement requires the encoder to produce vectors from text on a representative evaluation dataset.

### 7.4 Optional experiment with real neural embeddings

An **optional** `optional_neural.py` script uses `sentence-transformers/all-MiniLM-L6-v2` and requires installing Sentence Transformers and downloading a pretrained model. It is separate from the no-dependency core lab, has not been run in the required validation, and makes no guarantees about rank quality.

If you choose to run it, compare its top results with the hand-authored fixture and inspect the actual source passages. Different ranks are entirely possible and useful for discussion. Never transfer thresholds between the synthetic and neural settings.


> **Pause & retrieve:** How would you detect that a score threshold removes the only relevant document?

## 8. Engineering decisions and production trade-offs

> **Reading session 3/3 · ~15 min** — Engineering decisions and production trade-offs. Focus on the examples and confirm the stated limitation before continuing.

### 8.1 Which score should the API expose?

Return **both the raw metric identity and its value**. A clear API contract is safer than an ambiguous `score` field. If you also provide a user-facing 0-to-1 display value, name it as a display transformation and do not label it “confidence.”

For example:

```json
{
  "document_id": "doc-restore",
  "source_id": "runbooks/service-restore",
  "rank": 2,
  "retrieval_score": {
    "metric": "cosine_similarity",
    "value": 0.9759,
    "direction": "higher_is_closer"
  }
}
```

This JSON is an example of an application contract, **not** a database-native response.

### 8.2 Should you always retrieve the maximum number of chunks?

No. Increasing `k` can improve the chance of including useful evidence, but can also introduce irrelevant content, lengthen the prompt, increase processing cost, and crowd out useful passages in the available context. Evaluate `k` jointly with chunk size, deduplication, reranking, and the generator's available context budget.

A user asking for one specific invoice location may benefit from fewer, precise passages. A multi-step incident diagnosis may need several independent sources. There is no universally correct `k`.

### 8.3 Exact versus approximate search

The lab scans every allowed vector to compute exact cosine. That ensures the *mathematically nearest* candidates in the fixture are returned (subject to validation and candidate constraints). Production systems often use Approximate Nearest Neighbor indexes, such as HNSW or IVF, to trade some retrieval exactness for latency and resource efficiency.

An ANN index can differ from exact rankings even with the same embeddings and metric. A useful operational comparison is **ANN recall against an exact-search reference**, not just user-facing answer accuracy. This topic will be deepened in later performance chapters.

### 8.4 A shortlist of failure modes

| Failure | Misleading symptom | Engineering check |
|---|---|---|
| Wrong metric direction | “Strong” distance treated as high confidence | Trace metric and sort direction end to end |
| Representation drift | New query encoder with old indexed vectors | Validate encoder ID, revision, normalization and dimensions |
| Topic match, wrong task | Postmortem outranks recovery steps | Label answer suitability; inspect source text and task type |
| No matching evidence | Nearest-neighbor result always exists | Add no-answer cases and explicit abstention decisions |
| Tiny `k` | Relevant source appears just below cut-off | Inspect Recall@k and MRR@k across k |
| Large `k` | Relevant text buried under duplicates/noise | Inspect marginal gain, cost, and duplication |
| Stale data | Old runbook still ranks well | Track document version, index freshness, invalidation |
| Inappropriate access | Correct-looking restricted content leaks | Enforce policy-derived authorization before retrieving/exposing passages |
| Misleading telemetry | Dashboard displays similarity as 99% confidence | Store metric semantics and transform provenance |

### 8.5 Security and privacy boundaries

Relevance and access permissions are separate questions. A document can be both highly relevant and forbidden to the requester. **Semantic ranking is never an authorization layer.** The `scope` field in the fixture is supplied by the caller and therefore only demonstrates a selection step, not secure tenant isolation.

For production, derive scope from authenticated identity and authorized policies; verify filtering across query, rerank, caching, and generation components. Do not log sensitive full document contents or unrestricted queries merely to debug scores. Respect retention, consent, and operational access requirements.

### 8.6 Observability that helps diagnosis

A useful retrieval trace typically includes:

- Query/experiment ID and redacted request category, not necessarily the raw question.
- Index revision, encoder ID and version, chunking/preprocessing configuration, configured metric and query parameters.
- Allowed candidate count, top-k hit IDs, source IDs, metric + direction, ranking positions and cutoff or threshold.
- End-to-end latency, retrieval duration, approximate versus exact mode, cache status, and error or timeout conditions.
- Offline relevance judgments, where available, in separately controlled evaluation datasets.

Observe aggregate performance and samples, but avoid presenting raw embedding distance as a measure of user success. Ultimately, compare retrieval signals against the product's quality criteria and human-reviewed examples.

## 9. Exercises and knowledge check

### Exercise 1 — Read the score contract

A retriever returns three cosine **distances**: `0.12`, `0.28`, `0.07`. Which candidate is closest? Convert all three to cosine similarities under the `1 - distance` definition. Explain why sorting the distances descending would be a bug.

**Expected evidence:** correct ordering, explicit distance-to-similarity calculation, and acknowledgment that the numbers are not probabilities.

### Exercise 2 — Explain three returned results

Use `run_lab.py`. Select `q-recover`, `q-invoice`, and `q-retention`. For each, record the top candidate, cosine value, associated `source_id`, whether the candidate can actually answer the question, and what your application should do next.

**Expected evidence:** recognize the task-incorrect postmortem; cite the invoice guide as useful evidence; identify that the retention query is unanswerable from the fixture despite its high score.

### Exercise 3 — Tune thresholds without claiming universal defaults

Run the provided sweep. Explain why a threshold of 0.99 reduces answerable-query recall but leaves the no-answer false-positive rate unchanged. Propose at least one additional validation signal that could prevent unsupported answers.

**Expected evidence:** a concrete trade-off using measured values; no claim that a single cosine threshold reliably proves answerability.

### Exercise 4 — Audit the top-k contract

Add a test that changes the ordering of fixture records while leaving the same vectors and IDs. Confirm identical ranked results. Add another test that attempts to search with a different encoder version and expects a failure.

**Expected evidence:** deterministic tie or ranking behavior and explicit representation mismatch rejection.

### Exercise 5 — Production decision record

Your team is selecting a search service for a 500,000-document internal knowledge base. Write a one-page decision memo identifying the score type the service returns, its intended ranking direction, how to evaluate exact versus ANN recall, how to prevent restricted-record leakage, and which telemetry should be collected.

**Expected evidence:** defensible engineering assumptions, validation plan, and an honest distinction between prototype and production capabilities.

### Exit gate and rubric (10 points)

| Dimension | Points | Evidence |
|---|---:|---|
| Accurate metric and score interpretation | 2 | Correct math, conversion, sorting direction |
| Retrieval implementation understanding | 2 | Validations, stable ranks, proper source IDs |
| Three-case failure diagnosis | 2 | Useful, misleading, and unanswerable results explained |
| Evaluation and threshold reasoning | 2 | Reads Recall@k, MRR@k, false-positive rate accurately |
| Production judgment | 2 | Scope, versions, observability, limitations |

**Passing proposal:** at least 8/10, no zero in metric interpretation or failure diagnosis. This is an editorial rubric for the course, not independently validated educational scoring.

## 10. Summary and next steps

You should now be able to tell a teammate what a result such as `0.9759` means **only after** knowing the metric, its direction, the encoder and corpus configuration, and the query context. You should also be able to say what it does **not** mean.

The important conclusions are:

1. Search retrieves candidates; it does not certify correctness, sufficiency, or permissions.
2. Score conventions differ. Cosine similarity, cosine distance, dot product, and reranker scores are not interchangeable names for the same quantity.
3. Top-k always ranks the available candidates; the best available document can still be irrelevant.
4. Numeric thresholds can be useful but must be selected and validated against labeled task outcomes, including unanswerable queries.
5. Reliable retrieval needs stable identities, source provenance, compatible model versions, explicit score contracts, and observability.

**Next chapter:** `rag.m02.c03 — Metadata Filtering and Retrieval Scope`. You will learn how to narrow candidate sets and, crucially, why relevance filters must not be mistaken for authorization.

---

## Source provenance and further reading

**Primary instructional source (S3, user-provided transcript):** `Production-RAG.txt` around **1:03:06–1:08:00** (query embeddings and vector retrieval), **1:15:00–1:17:40** (top-k and distances), and **1:18:03–1:21:17** (search with scores and distance/similarity distinction). The chapter retains those learning topics and corrects ambiguous statements using independently checked official documentation. The source's descriptions that imply raw embeddings are routinely supplied to the LLM as readable context are not reproduced as fact; retrieved **text passages** supply the typical context in text RAG.

**Technical references (S1, independently checked on 2026-11-24):**

- [pgvector documentation — supported distance operators, cosine and inner product conventions](https://github.com/pgvector/pgvector)
- [Qdrant search documentation — similarity search and score thresholds](https://qdrant.tech/documentation/search/)
- [Qdrant migration guidance — score differences across vector stores](https://qdrant.tech/documentation/migration-guidance/diagnosing-discrepancies/)
- [Weaviate distance metrics](https://docs.weaviate.io/weaviate/config-refs/distances)
- [OpenAI Embeddings guide — search by vector representations](https://developers.openai.com/api/docs/guides/embeddings)
- [OpenAI Retrieval guide — search and ranking options](https://developers.openai.com/api/docs/guides/retrieval)
- [Sentence Transformers documentation](https://www.sbert.net/)

**Original editorial content (S4):** the fictional Orion corpus, four-dimensional vectors, relevance labels, counterexamples, Python standard-library implementation, evaluation metrics, tests, exercises, and discussion prompts. The toy fixture deliberately constructs a high-similarity wrong hit and a high-similarity no-answer hit; neither should be interpreted as empirical evidence about real model performance. All numbers reported in the chapter were reproduced from this fixture.

**Publication gates:** technically tested core lab and initial editorial self-check completed. Real-model benchmarking, external SDK integration, security review, and pedagogical review with students are pending.
