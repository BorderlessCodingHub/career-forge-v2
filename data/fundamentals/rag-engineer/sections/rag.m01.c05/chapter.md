---
id: rag.m01.c05
guide: production-rag
module: rag.m01
title: Embeddings, Similarity and Representation
subtitle: Understand what vectors can—and cannot—tell a retrieval system
level: foundational
kind: concept
priority: core
estimated_read_minutes: 30
estimated_lab_minutes: 45
prerequisites:
- rag.m01.c04
learning_objectives:
- Distinguish lexical TF-IDF vectors from learned dense embeddings and trace their role in retrieval.
- Calculate and interpret dot product, cosine, Euclidean distance, and normalization.
- Diagnose lexical and semantic ranking failures without interpreting scores as confidence.
- Check encoder compatibility and propose an evaluation with traceable document IDs.
source_topics:
- RAG-04
source_coverage: supported
verification_status: official-documentation-checked-and-stdlib-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m01.c05/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m01.c05.zip
source_original_sha256: cffe0ec097155eb32d82bb029041b0b701dac783b9d5f965c1dbe685c5e144b5
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m01.c05.md
---

# Embeddings, Similarity and Representation

> **Engineering question:** When a user asks a question using different words from the documentation, how can a retrieval system search for meaning—and how do we know whether a similarity match deserves to be trusted?

Imagine a developer searching the Orion technical documentation assistant for:

**“How do we recover from a software interruption?”**

The operations handbook contains an article titled *“Outage Response and Service Restoration.”* It may be relevant even though the query and article do not contain the same words. A purely lexical retriever can miss that relationship. A learned embedding model may place the two texts near one another in its representation space, making the article retrievable as a candidate.

However, *may* is the important word. Embeddings can capture useful similarities; they do not understand correctness, authorization, or operational relevance automatically. A result can look semantically close and still be the wrong source. A document can rank first simply because all other candidates are worse.

This chapter shows how numerical representations enable similarity-based retrieval, how to calculate the principal metrics, and how to reason about cases where they fail. It connects the ingestion and chunking work from the preceding chapters to the vector indexes introduced in Module 02.

**Scope boundary:** The required lab computes real vector mathematics and performs real nearest-neighbor ranking on **lexical TF-IDF vectors** produced from a synthetic corpus. TF-IDF is *not* a neural semantic embedding model; our code makes this difference explicit. An **optional**, independently run `Sentence Transformers` experiment demonstrates genuine pretrained neural embeddings if the learner chooses to download a model. The core lab does not download any models or call any API.

---

## 1. Learning objectives and prerequisites

After this chapter, you should be able to:

1. Distinguish lexical TF-IDF vectors from learned dense embeddings and trace their role in retrieval.
2. Calculate and interpret dot product, cosine, Euclidean distance, and normalization.
3. Diagnose lexical and semantic ranking failures without interpreting scores as confidence.
4. Check encoder compatibility and propose an evaluation with traceable document IDs.

**Prerequisite:** `rag.m01.c04 — Chunking Strategies and Context Boundaries`. You should understand what a document chunk is, why source IDs matter, and how context can be lost across chunk boundaries. Basic Python and arithmetic are sufficient. No machine-learning training experience is required.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why text needs a numerical representation → A mental model: distance, direction and neighborhoods | ~15 min |
| 2 | From scores to candidate retrieval → Engineering decisions: selecting a representation | ~15 min |
| 3 | Production considerations → References and source provenance | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Why text needs a numerical representation

> **Reading session 1/3 · ~15 min** — Why text needs a numerical representation. Focus on the examples and confirm the stated limitation before continuing.

Computers can store a sentence as a string, but arithmetic does not directly tell us whether *“restore service after an outage”* and *“recover from a software interruption”* have related meanings. String comparison is largely concerned with exact characters or substrings. Search systems therefore use a **representation** of text on which matching and ranking operations can be performed.

A **vector** is an ordered collection of numbers:

\[
\mathbf{v}=[0.72,-0.14,0.33,\ldots]
\]

Its **dimension** is the number of components. A 384-dimensional vector has 384 components; it does not have 384 understandable natural-language labels. For most learned embeddings, individual coordinates are not safely interpretable as explicit features like *billing* or *networking*. The meaningful behavior emerges from how the model positions texts relative to other texts and from how that space was trained.

A trained **embedding model** maps an input to this numerical space. It is typically optimized so that certain pairs of related inputs receive representations that retrieval metrics can distinguish from unrelated pairs. The details vary by model family and training objective. A chat model, in contrast, is normally used to generate or reason over text. Both may rely on neural networks, but they serve different application interfaces and purposes.

### Two very different kinds of text vectors

| Property | Lexical TF-IDF vectors | Learned dense embeddings |
|---|---|---|
| Source of representation | Term counts weighted by corpus statistics | Model weights learned from training data |
| Dimensionality | Usually based on vocabulary size | Determined by the model or selected configuration |
| Coordinates | Correspond to known vocabulary terms | Generally not directly human-readable |
| Good at | Shared words, identifiers, rare technical terms | Some paraphrases and semantic relationships |
| Common failure | Different words with similar meaning | Exact identifiers, narrow distinctions, domain shifts |
| This chapter's core lab | **Implemented and tested** | **Not implemented in core lab** |
| Optional lab | — | **Actual pretrained encoder**, download required |

Both approaches produce vectors and can be compared mathematically. Only the second uses learned semantic representations. This distinction will matter whenever we compare lexical, vector, and hybrid retrieval later in the curriculum.

## 3. How embeddings enter the two RAG pipelines

Recall the architecture from Chapter 02. Indexing prepares searchable representations; answering uses a question to find related representations.

```text
INDEXING / OFFLINE OR ASYNCHRONOUS

source documents
      |
      v
parse + normalize -> chunks with source_id / chunk_id / version
      |
      v
compatible document encoder
      |
      v
vector representations + source metadata
      |
      v
index (Module 02)

QUERY / ONLINE

user question
      |
      v
compatible query encoder
      |
      v
query vector
      |
      v
nearest-neighbor ranking (+ metadata authorization filters)
      |
      v
candidate chunk IDs -> source text -> context -> generation
```

The encoder used for queries and the encoder used for documents must produce **compatible representations**. In simple models, this means applying the same embedding model to both sides. In asymmetric retrieval models, it may mean using purpose-specific **query** and **document** encoder routes from the same trained retrieval system, not literally calling the same function with the same prefix. Sentence Transformers, for example, provides `encode_query` and `encode_document` for this distinction [S1].

**Same dimension is not enough.** Two unrelated models can both emit 384-dimensional vectors, yet their coordinates can represent different learned spaces. Direct cosine comparison may return a number, but the number has no validated retrieval meaning. Track at least the embedding model ID, revision, task-specific encoding configuration, preprocessing, and vector dimension. Rebuilding an index can be required when these change [S4].

### Embeddings are not the source of truth

The numerical vector is an index representation, not a replacement for the original document. A production retrieval record still needs a stable chunk ID, source ID, location, permissions or tenant scope, content-version information, and the text that might later be given to the language model.

A model's answer needs to cite the source text, **not the embedding coordinates**. And retrieval permissions must be enforced against source metadata; a similar vector is not proof that a user has the right to view a document.

## 4. A mental model: distance, direction and neighborhoods

For learning, picture each vector as an arrow from an origin. Two vectors may point in similar directions; they may have different lengths; and they may lie at different geometric distances.

For example:

\[
\mathbf{a}=[1,0],\qquad \mathbf{b}=[10,1],\qquad \mathbf{q}=[1,0]
\]

The **dot product** multiplies matching components and adds them:

\[
\mathbf{q}\cdot\mathbf{a}=1\qquad\mathbf{q}\cdot\mathbf{b}=10
\]

It strongly favors the longer vector `b`. But direction tells a different story: `a` points exactly where `q` points, while `b` is only almost aligned.

We need several metrics because different questions lead to different rankings.

### 4.1 Dot product

For vectors with the same dimension:

\[
\mathbf{a}\cdot\mathbf{b}=\sum_{i=1}^{n}a_i b_i
\]

Dot product depends on both alignment and magnitudes. It can be a useful retrieval score when the model is trained for it, but you cannot assume that a larger raw dot product always means a better answer. Its scale is not intrinsically bounded.

### 4.2 Vector length and normalization

The Euclidean or L2 **norm** measures magnitude:

\[
\lVert\mathbf{v}\rVert_2=\sqrt{\sum_{i=1}^{n}v_i^2}
\]

A unit-normalized vector has length one:

\[
\hat{\mathbf{v}}=\frac{\mathbf{v}}{\lVert\mathbf{v}\rVert_2}
\]

We cannot normalize the zero vector because its length is zero. The lab raises an explicit error for that case. Not every embedding provider returns unit-normalized vectors; check the model's documentation. OpenAI documents unit-normalized outputs for its current embedding models [S2].

### 4.3 Cosine similarity

Cosine similarity compares the angle between **nonzero** vectors:

\[
\operatorname{cosine}(\mathbf{a},\mathbf{b})
=\frac{\mathbf{a}\cdot\mathbf{b}}{\lVert\mathbf{a}\rVert_2\lVert\mathbf{b}\rVert_2}
\]

For real, nonzero vectors, the score lies in the interval `[-1, 1]`:

- `1` means the same direction;
- `0` means orthogonal directions;
- `-1` means opposite directions.

For many real embedding datasets, the occupied range can be much narrower than this theoretical interval. A score of `0.8` is **not** an 80% chance that a retrieved document is correct. Score distributions vary across models, corpora and query types.

For `q`, `a` and `b` from our example:

| Candidate | Dot product with `q` | Cosine with `q` |
|---|---:|---:|
| `a = [1, 0]` | 1.0000 | 1.0000 |
| `b = [10, 1]` | 10.0000 | approximately 0.9950 |

One metric prefers `b`; the other prefers `a`. Neither metric can tell you whether the text associated with the vector answers a user's question. They only score the selected representation geometry.

If both vectors are unit-normalized, the dot product equals cosine similarity. That is an algebraic identity, not a rule that all embedding models are normalized [S2, S3].

### 4.4 Euclidean distance

Euclidean distance measures straight-line separation:

\[
\operatorname{distance}(\mathbf{a},\mathbf{b})
=\sqrt{\sum_{i=1}^{n}(a_i-b_i)^2}
\]

With unit-normalized vectors:

\[
\lVert\mathbf{a}-\mathbf{b}\rVert_2^2=2-2\operatorname{cosine}(\mathbf{a},\mathbf{b})
\]

Thus, for unit-length vectors, Euclidean and cosine induce equivalent nearest-neighbor rankings if scored consistently. Without normalization, they can disagree. There is no universal winner among metrics: you should use the metric supported and intended by the model, index and retrieval objective.


> **Pause & retrieve:** How can a high dot product arise from vector magnitude rather than topical match?

## 5. From scores to candidate retrieval

> **Reading session 2/3 · ~15 min** — From scores to candidate retrieval. Focus on the examples and confirm the stated limitation before continuing.

Suppose you have three documentation chunks represented by vectors and one user question vector. A simple retriever compares the query with each document vector, ranks results by its chosen score, and returns the top `k`. This is **candidate generation**, not answer verification.

```python
from vector_math import cosine

query = [1.0, 0.0]
documents = {
    "runbook-a": [1.0, 0.0],
    "runbook-b": [10.0, 1.0],
    "billing": [0.0, 1.0],
}

ranked = sorted(
    ((cosine(query, vector), doc_id) for doc_id, vector in documents.items()),
    key=lambda pair: (-pair[0], pair[1]),
)
for score, doc_id in ranked:
    print(doc_id, round(score, 4))
```

This code executes the actual equation. The vectors above are **hand-authored geometric examples**, not neural embeddings of the document titles. Their only purpose is to make metric behavior inspectable.

A full retrieval system will eventually need vector indexing, updates, metadata filters and performance trade-offs. Those topics belong to Module 02. For this chapter, **exact search** over a tiny corpus is enough to isolate the concept.

### What is top-k, really?

Top-k means *the k highest-ranked candidates among those considered*. It does not mean *k sufficiently relevant pieces of evidence*. If none of the documents answers the question, the top-ranked candidate is still the top-ranked candidate. A threshold may reject low-scoring candidates, but a global numeric cutoff has to be calibrated on representative queries, and can still accept convincing-looking false matches.

Treat score inspection as a diagnostic, not as a substitute for labeled evaluation. In the RAG curriculum you will learn to measure **Recall@k**, **MRR**, citation accuracy and downstream answer quality; the complete evaluation methodology is covered in the separate Evaluation & Observability guide.

## 6. A real lexical-vector baseline—and why it surprises us

The mandatory lab trains a small TF-IDF encoder on **seven synthetic technical-document passages**. Each term receives a weighted coordinate derived from term frequency and inverse document frequency. We then compare those vectors using the same cosine formula.

This provides a transparent example of the mathematics without claiming that TF-IDF learns paraphrases. It also has an engineering advantage: the full experiment runs under Python's standard library, without downloading weights.

### 6.1 Building the representation

`representation.py` determines a vocabulary from the supplied corpus, computes inverse document frequencies, and turns each text into a vector in that vocabulary space. Its steps are conceptually:

```text
synthetic corpus
     |
     v
tokenize text (casefold, Unicode word tokens)
     |
     v
count document frequency -> compute IDF -> freeze vocabulary
     |
     v
transform each document + query into TF-IDF-weighted vectors
     |
     v
rank using exact cosine similarity
```

Unlike neural embeddings, **each coordinate here is a named token in the vocabulary**. An unseen query term produces no positive coordinate. An all-unseen query becomes a zero vector and is reported as having no lexical candidate; the code avoids pretending its cosine is meaningful.

The lab's encoder calculates:

\[
\operatorname{idf}(t)=\log\frac{1+N}{1+\operatorname{df}(t)}+1
\]

Where `N` is the number of documents and `df(t)` is how many documents contain token `t`. The term weighting is a simple `tf × idf`. This is a teaching baseline, not a drop-in replacement for scikit-learn's full configurable `TfidfVectorizer` [S3].

### 6.2 What the actual lab returned

The following results were generated by running the shipped code on the supplied fixture. Cosine numbers are **corpus-specific lexical-vector scores**, not probabilities.

| Query | Highest-ranked result | Score | Interpretation |
|---|---|---:|---|
| `Which production incidents escalate after 15 minutes?` | `inc-runbook` | 0.6609 | Relevant document found through shared words and numbers |
| `How do I dispute an invoice?` | `billing-refund` | 0.3967 | A less suitable billing passage outranked the dispute policy |
| `How do I recover from a software interruption?` | `billing-refund` | 0.2805 | Misleading lexical overlap with common words; the outage passage was not selected |
| `ERR-4821` | `error-code` | 0.4477 | Identifier tokens located an exact matching passage in this fixture |
| `ZXY-99999` | No candidates | — | Unseen terms created a zero lexical query vector |

**A surprising result worth studying:** the second and third queries can rank irrelevant passages because the simple tokenizer has no stopword policy and cannot interpret paraphrases. The baseline also tokenizes a hyphenated identifier into separate parts; in a different corpus that could introduce false positives. This is not a demonstrated failure of a neural embedding model. It is a concrete limitation of the **lexical baseline**.

A neural retrieval model may improve a paraphrase query—but might also confuse related operational concepts or fail to distinguish two error codes. The optional experiment exists to **test** that claim rather than assume it.

### 6.3 Relevance needs a reference answer

The fact that a document ranks first does not make it correct. Before declaring a model better, define expected relevant documents for representative questions:

```json
{
  "query": "How do I recover from a software interruption?",
  "relevant_document_ids": ["inc-outage"],
  "reason": "Service restoration and outage response procedures"
}
```

Then evaluate the observed ranking against that reference. Change only one variable at a time: representation model, preprocessing, metric or corpus segmentation. A small fixture may reveal a defect, but it cannot establish general accuracy across a production workload.

## 7. Optional experiment: actual neural embeddings

The file `optional_neural.py` provides a separate experiment using a **pretrained Sentence Transformers model**. It is not run as part of the tests. Its model may require substantial initial downloads, and runtime or ranking can vary by environment and model revisions.

```bash
python -m pip install "sentence-transformers==6.3.0"
python optional_neural.py
```

The script uses a public pretrained model (`sentence-transformers/all-MiniLM-L6-v2`) and task-oriented query/document encoding:

```python
from sentence_transformers import SentenceTransformer

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
doc_vectors = model.encode_document(
    ["The outage response team restores service."],
    normalize_embeddings=True,
)
query_vector = model.encode_query(
    "How can I recover from an interruption?",
    normalize_embeddings=True,
)
```

This **does** generate neural embeddings, unlike the TF-IDF baseline. However, results are not verified by the mandatory lab test suite. Running the optional script requires local model downloads and possibly significant RAM. No paid API credentials are used. For any serious comparison, record the model name and revision, the environment, the query list, expected relevant documents and the actual measured rankings [S1].

The Sentence Transformers documentation specifically distinguishes query/document encoders for asymmetric retrieval. If the chosen model does not have different prompt routes, these methods may behave similarly—but use the model's recommended retrieval interface rather than guessing.

## 8. Engineering decisions: selecting a representation

A useful decision process starts with questions about the workload, not with a model leaderboard.

| Workload characteristic | Baseline to test | Why | What can go wrong |
|---|---|---|---|
| Exact error codes, product IDs and version strings | Lexical retrieval | Precise token matching can be essential | Normalization may split or erase identifiers |
| Natural-language paraphrases | Learned dense embeddings | May capture relationships between different expressions | Domain jargon or negation may be poorly represented |
| Mixed technical questions | Lexical and dense comparison; later hybrid | Different representations catch different query patterns | More moving parts, latency and tuning |
| High-stakes factual questions | Retrieval plus verified sources and evaluation | Ranking alone does not establish correctness | Missing sources, outdated documents, unsupported answers |
| Frequent corpus/model updates | Versioned encoders and rebuild plan | Mixed embedding spaces can corrupt ranking quality | Silent model revision drift and incomplete migrations |

The *best* number of dimensions or particular model cannot be selected from a universal rule. Larger vectors may increase storage and compute needs, but do not guarantee higher quality. Assess candidate encoders on **your queries**, languages, domains, and relevant-document labels; inspect costs, throughput, licenses and operational constraints.

### Three questions before choosing cosine

1. **What did the model train for?** Some encoders assume dot product or another metric; do not override this casually.
2. **Are vectors unit-normalized?** If not, the dot product also captures magnitude; cosine compares direction.
3. **Is the representation space compatible?** Matching dimensionality alone does not validate a vector comparison.

### A model-change protocol

If a team replaces its embedding model, record the old and new model identifiers and preprocessing rules. Build a new representation index from the original text, test the new retrieval behavior against a labeled query set, compare latency/cost, and only then switch serving traffic. Preserve rollback options until the evaluation supports the change. Depending on the system, dual indexes can support a controlled migration [S4].

Our lab implements a smaller version of this safety mechanism. Every `Embedding` is tagged with a `VectorSpace` containing model ID, revision fingerprint and vector dimension. The `ExactIndex` rejects documents or queries from a different space, even if both happen to have the same dimension. It makes silent cross-model score comparisons less likely.


> **Pause & retrieve:** Why does a model-space mismatch make a cosine comparison meaningless?

## 9. Production considerations

> **Reading session 3/3 · ~15 min** — Production considerations. Focus on the examples and confirm the stated limitation before continuing.

**Failure mode 1 — Irrelevant text looks similar.** A question about *not escalating* and a policy about *escalating* may share most words. Similarity alone may not preserve logical polarity or procedural conditions. Preserve passages with sufficient context, consider filtering and reranking, and evaluate the actual questions your users ask.

**Failure mode 2 — Identifier collisions.** `ERR-4821` and `ERR-4822` could lead to very similar neural embeddings. When exact identity matters, complement semantic search with lexical or structured filtering and validate the entity match before generating an answer.

**Failure mode 3 — Score misinterpretation.** A cosine score is not a probability of correctness. Logging score distributions is useful, but calibration requires evidence. Thresholds selected on one corpus may fail after changes to the corpus, queries or model.

**Failure mode 4 — Invisible model drift.** Even if output dimensions remain stable, a new encoder revision or different normalization/prompt configuration can change rankings. Pin and record model versions and test migrations against a benchmark.

**Failure mode 5 — Lost permissions.** Vectors are derived from source content and may contain information about that content. Access control must protect indexes and retrieved text, and filters must be applied at retrieval time as appropriate. Do not send confidential source text to an external embedding provider without appropriate authorization and data-handling review.

**Failure mode 6 — Stale or untraceable chunks.** An embedding is only as useful as the passage and source metadata it represents. Maintain source IDs, text versions and reindex workflows so that deletions and updates propagate correctly. An answer should cite original source passages, not numeric scores.

**Failure mode 7 — Scaling exact search indefinitely.** Our lab compares a query with every candidate. This is understandable for seven documents but computationally expensive at scale. Approximate nearest-neighbor indexes can accelerate large collections while introducing quality and operational trade-offs; those will be studied in Module 02.

**Failure mode 8 — Misleading model evaluation.** A model that fixes a paraphrase may worsen error-code precision. Evaluate by query category rather than relying only on one aggregate score. Distinguish recall, ranking, generation grounding, and user-visible correctness.

### What to log during a retrieval experiment

Log the query ID (rather than sensitive raw queries where avoidable), encoder ID/revision, preprocessing version, index version, document/chunk IDs, allowed source or tenant scope, rank, retrieval score, duration, and judgment against labeled relevance where available. These events enable reproducibility and regression analysis; omit or protect sensitive content in production telemetry.

## 10. Knowledge check

**Question A — Metrics.** For `q = [1, 0]`, `a = [1, 0]` and `b = [10, 1]`, calculate dot product and cosine scores. Explain why the first metric favors `b` and the second favors `a`.

**Question B — Score interpretation.** A similarity search returns a top result with cosine `0.91` for a documentation query. Can the team report that the answer is correct with 91% confidence? What evidence would be needed before making a claim about quality?

**Question C — Compatibility.** Two embedding services both produce 384-dimensional vectors. Explain why this alone does not establish that documents from one and queries from the other can be compared.

**Question D — Failure analysis.** Why might the lexical baseline rank an invoice document for an outage query? Name one improvement that helps lexical retrieval and one change that needs a measured neural retrieval comparison.

**Practical exercise 1 — Required.** Run `python run_lab.py` and inspect all query rankings. Use the `fixtures/corpus.json` text to explain one relevant result and two surprising ones. Record why a top-1 score is insufficient to declare an answer trustworthy.

**Practical exercise 2 — Required.** Modify the query set with two exact identifiers and two paraphrases. Predict which queries the lexical TF-IDF representation will handle poorly, run the results, and compare your predictions with the output.

**Practical exercise 3 — Required.** Write a short architectural decision record comparing exact keyword retrieval, learned embeddings and a future hybrid approach for a mixed incident/runbook corpus. List what evaluation data you would collect to choose among them.

**Practical exercise 4 — Optional.** Install Sentence Transformers and run `optional_neural.py`. Record the actual top-3 rankings for the paraphrase query and the error-code query, then explain whether the observed differences support a next experiment. Do not claim one model is universally better based on seven passages.

### Exit gate: evidence required

To complete this chapter, a student should be able to:

- Explain embedding versus generation models without conflating vector similarity and answer quality.
- Show a correct cosine calculation, including a normalization edge case.
- Identify that the core lab produces **lexical vectors**, not neural embeddings.
- Identify the expected source for an outage query even when the lexical baseline ranks an irrelevant document.
- Describe how source identity and model/version compatibility prevent misleading retrieval behavior.
- Propose an evaluation with labeled relevance judgments rather than rely on a single example.

## 11. Summary and connection to the next chapter

Embeddings are **representations**, not facts. Similarity metrics let a system rank representations, but cannot establish correctness, authorization, or completeness on their own. Cosine similarity is about orientation; dot product also depends on vector magnitudes; Euclidean distance is about separation. Unit normalization changes how these metrics relate. Query and document vectors must belong to compatible trained spaces, and their scores need workload-specific evaluation.

The required lab implements the mathematics and a transparent lexical vector baseline. A separate optional experiment runs a genuine neural model. That distinction matters because **a pedagogical simulation should never masquerade as empirical proof**.

In `rag.m02.c01 — Vector Indexes, Metadata and Persistence`, we will use these representation principles to build a versioned, persistent vector index and consider how retrieval remains correct as documents change.

---

## Glossary

| Term | Meaning |
|---|---|
| Embedding | Numeric representation of input produced by an encoding method; learned embeddings come from trained models |
| Dense vector | Vector with many potentially nonzero coordinates, commonly emitted by learned text embedding models |
| Sparse vector | Vector with comparatively few nonzero coordinates; lexical TF-IDF is an example |
| Vector dimension | Number of numeric components in a vector |
| Dot product | Sum of elementwise products; combines alignment and magnitude |
| L2 norm | Euclidean magnitude of a vector |
| Unit normalization | Rescaling a nonzero vector to norm 1 |
| Cosine similarity | Normalized dot product, comparing directions |
| Euclidean distance | Straight-line separation between vector positions |
| Nearest neighbor | Candidate with the highest similarity or lowest distance under a defined metric |
| Top-k | The k highest-ranked candidates; not necessarily k relevant documents |
| Embedding space | Shared representation system defined by a compatible encoder/configuration |
| OOV | Out-of-vocabulary; tokens not known to a lexical representation |
| Retrieval relevance | Relationship between a query's information need and a candidate document |

## References and source provenance

**Original instructional source (S3):** User-provided `Production-RAG.txt`, particularly approximately **48:13–1:00:55** on embedding versus chat models, vector dimensionality, normalization, cosine similarity, document and query encoding, and retrieval failure modes around exact identifiers; also **1:46:24–1:56:56** on retrieval and lexical-versus-semantic mismatch. This source inspired the instructional scope. Generalized numerical gains, absolute claims about dimensions and universal failure percentages were **not** adopted as verified facts.

**Official primary references (S1):**

- **[S1] Sentence Transformers — Semantic Search.** Guidance on document/query encoding, similarity and asymmetric search. https://sbert.net/examples/sentence_transformer/applications/semantic-search/README.html
- **[S2] OpenAI Developer Docs — Vector Embeddings.** Clarifies the geometry of normalized output vectors and cosine/dot equivalence for its documented models. https://developers.openai.com/api/docs/guides/embeddings
- **[S3] scikit-learn — TF-IDF and cosine similarity.** Technical reference for lexical vectorization and cosine scoring; the lab intentionally implements a simplified variant. https://scikit-learn.org/stable/modules/generated/sklearn.feature_extraction.text.TfidfVectorizer.html and https://scikit-learn.org/stable/modules/generated/sklearn.metrics.pairwise.cosine_similarity.html
- **[S4] Google Cloud — Generate and manage vector embeddings.** Emphasizes stable model-version management and representation regeneration after changes. https://docs.cloud.google.com/sql/docs/postgres/generate-manage-vector-embeddings
- **[S5] Sentence Transformers on PyPI.** Optional laboratory dependency: release 6.3.0, November 11, 2026. https://pypi.org/project/sentence-transformers/6.3.0/

**Editorial original (S4):** Orion documentation corpus, mathematical worked examples, learning questions, and standard-library laboratory. The numerical rankings are reproducible **only on the included synthetic corpus** and must not be cited as field benchmarks.

**Technical verification:** 2026-11-24. Review referenced API documentation and model compatibility again before public deployment.
