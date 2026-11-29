---
id: rag.m02.c01
guide: production-rag
module: rag.m02
title: Vector Indexes, Metadata and Persistence
subtitle: Turn vectors into a reproducible, updateable retrieval asset
level: intermediate
kind: implementation
priority: core
estimated_read_minutes: 32
estimated_lab_minutes: 50
prerequisites:
- rag.m01.c05
learning_objectives:
- Design a versioned vector-record contract covering source identity, metadata, encoder compatibility, and access scope.
- Explain exact versus approximate nearest-neighbor indexing and the quality–latency trade-off.
- Build and test persistence, deterministic rebuilds, idempotent updates, and deletions.
- Plan safe migration, drift detection, and operational monitoring for a production index.
source_topics:
- RAG-05
source_coverage: supported
verification_status: official-primary-docs-checked-and-stdlib-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m02.c01/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m02.c01.zip
source_original_sha256: 5e0cbc162c178d71353df6c18f14a66ecdae11ca3b473aa7f05f8764bafbb373
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m02.c01.md
---

# Vector Indexes, Metadata and Persistence

> **Engineering question:** How do we store searchable vector representations so that queries remain reproducible, source references remain trustworthy, and document updates do not silently corrupt retrieval?

Imagine that the Orion technical documentation assistant already extracts source documents, splits them into chunks, and generates vector representations. Everything works in a notebook. Then the service restarts.

Where are the vectors? Can it recover the same results? What happens when a runbook is updated, the embedding encoder changes, or one document becomes confidential? If a chunk disappears from its original source, how does the index learn that it should stop returning the old version?

These are not edge cases. They are consequences of turning an experiment into a system that has a lifecycle.

In the previous chapter, you learned that a vector is a representation of text and that similarity is not correctness. Now we will give vectors **durable identities, metadata, and a versioned storage contract**. We will also distinguish two concepts often conflated in introductory tutorials:

1. A **vector index** is a data structure or access path used to find nearest neighbors in a collection of vectors.
2. A **vector database or vector store** is the broader system that can manage vectors, identifiers, payloads, search operations, updates, persistence, and—depending on the product—security, availability, and distributed operation.

An index may live inside a vector database, a database extension, or a specialized library. Persisting a Python dictionary to JSON is **not** the same as operating a production database, but it is a useful way to make the basic invariants visible.

**Scope boundary:** The required laboratory performs **real exact cosine nearest-neighbor searches** on six hand-authored four-dimensional vectors; it persists and reloads the records as a versioned JSON snapshot. It does **not** run neural embeddings, approximate nearest-neighbor (ANN) search, Chroma, Qdrant, or an LLM. The vectors are synthetic teaching inputs, not a claim about semantic retrieval quality.

---

## 1. Learning objectives and prerequisites

By completing this chapter, you should be able to:

1. Design a versioned vector-record contract covering source identity, metadata, encoder compatibility, and access scope.
2. Explain exact versus approximate nearest-neighbor indexing and the quality–latency trade-off.
3. Build and test persistence, deterministic rebuilds, idempotent updates, and deletions.
4. Plan safe migration, drift detection, and operational monitoring for a production index.

**Prerequisite:** `rag.m01.c05 — Embeddings, Similarity and Representation`. You should know what an embedding vector represents, how cosine similarity works, and why a query vector and document vector must share a compatible representation space. Familiarity with Python dictionaries, JSON, and unit tests is recommended.

**Learning artifact:** the `career-forge-rag-m02-c01-lab/` project. The assessment evidence is a deterministic rebuild with stable IDs, repeatable queries, explicit update/delete behavior, and a short operations decision record.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why indexing is a lifecycle problem → Architecture: constructing and publishing a searchable index | ~15 min |
| 2 | Hands-on: a minimal persistent vector index → Choosing storage and index technology | ~15 min |
| 3 | Production notes: reliability, observability and cost → References and source provenance | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Why indexing is a lifecycle problem

> **Reading session 1/3 · ~15 min** — Why indexing is a lifecycle problem. Focus on the examples and confirm the stated limitation before continuing.

A demonstration can compute ten embeddings and search them in memory. A real documentation system must also answer questions about **identity, change, and recovery**:

- Which source and chunk produced this vector?
- Does this record still represent the current revision of its source?
- Are the query and stored vectors compatible?
- Can the system reload a validated index after a restart?
- Does retrying ingestion accidentally add duplicates?
- What happens to the index when a document is deleted or its chunk boundaries change?
- How do we prevent a query from retrieving material outside its permitted scope?
- How do we recover if persistence is interrupted or a migration fails?

A vector does not answer any of these questions by itself. Its numeric coordinates are valuable only inside a surrounding data and operational contract.

Consider an outage runbook that originally produces two chunks. You index both. A week later, the author corrects the instructions and the new chunker produces three chunks. If you only insert the new records, the old two may remain searchable alongside the corrected text. The result is a **stale-evidence bug**: the generator could cite instructions that are no longer valid.

The solution requires reconciling source state with index state. That may involve stable IDs, source revisions, re-embedding, deletion of obsolete IDs, and a controlled index publish step. It is not solved merely by choosing a faster similarity function.

### The two ownership boundaries

**Indexing side:** receives prepared chunks, creates their representations, validates their schema, inserts or updates searchable records, and removes obsolete entries. The published index is an output of this process.

**Serving side:** receives a query, creates a compatible query representation, selects the permitted candidate scope, searches, and returns passages plus provenance. A future answering pipeline may pass those passages as **text** to an LLM. Standard retrieval-augmented generation does not require feeding raw stored vector arrays into the LLM's prompt.

This distinction is important because the source tutorial describes the Chroma-based indexing and query flows at a useful architectural level, but some of its verbal explanations blur the boundary between the vectors used for retrieval and the textual evidence ultimately supplied to generation. We retain the two-pipeline model while making that boundary explicit.

## 3. Mental model: the vector record and its index contract

A searchable record can be modeled as a tuple:

\[
 r = (\operatorname{id}, \operatorname{vector}, \operatorname{text}, \operatorname{source}, \operatorname{metadata}, \operatorname{version})
\]

There is no single universal schema. For this chapter, we deliberately choose a minimal, inspectable contract.

| Field | Purpose | Example |
|---|---|---|
| `record_id` | Stable chunk identity used in updates and citations | `chunk_28c...` |
| `source_id` | Identity of the upstream document | `runbooks/outages` |
| `source_revision` | Which version of the source the chunk represents | `rev-a2` |
| `chunk_index` | Position of the chunk within this source layout | `0` |
| `content` | Human-readable passage to return as evidence | An incident response paragraph |
| `vector` | Numeric representation used for ranking | `[0.95, 0.05, 0, 0]` |
| `tenant_id` | Declared data partition in this lab | `team-a` |
| `document_type` | Basic record classification | `runbook` |

The **index specification** has additional fields applying to every vector in the collection:

| Index field | Why it matters |
|---|---|
| `dimension` | Rejects vectors with incompatible component counts |
| `encoder_id` | Identifies the intended embedding/representation method |
| `encoder_revision` | Pins the representation implementation or model revision |
| `preprocessing_version` | Documents how input text was prepared for encoding |
| `metric` | States how candidates will be ranked (cosine in the lab) |
| `schema_version` | Allows explicit storage-format migrations |

The distinction between record and index-level metadata is useful. A **source revision** might change for one record. An **encoder revision** changes the meaning of the entire comparison space. Even if two encoders both output 384 dimensions, their coordinates are not interchangeable without explicit compatibility evidence.

### Stable record IDs are a design decision

For the lab, the identity formula is:

```python
from hashlib import sha256
import json

def stable_chunk_id(source_id: str, chunk_index: int) -> str:
    canonical = json.dumps(
        [source_id, chunk_index], sort_keys=True, separators=(",", ":"),
        ensure_ascii=False, allow_nan=False,
    ).encode("utf-8")
    return "chunk_" + sha256(canonical).hexdigest()[:24]
```

The implementation additionally validates its inputs and uses the same deterministic encoding for persistence. The important property is that rerunning indexing for the *same source and chunk position* generates the same record ID. Updating the content at that position updates that record rather than creating an accidental duplicate.

However, this scheme has a cost: when chunk boundaries change, the same index may refer to a different span of text. The record identity remains stable while the content changes. For stronger passage-level provenance, a production design might attach a chunk-layout revision, a source span, and a content hash—or choose a different identity strategy and explicitly reconcile obsolete IDs. There is no magic identifier that eliminates the need to track source changes.

**Do not use similarity score as an ID.** Two unrelated passages can receive similar scores. Scores vary by query and metric; they are not stable document identities.

## 4. Exact vector search versus approximate indexes

Suppose our collection has \(N\) records, each with a \(d\)-dimensional vector. An exact full scan computes a similarity or distance for every candidate and sorts or selects the closest \(k\). A straightforward implementation performs approximately \(O(Nd)\) arithmetic work per query before ranking overhead.

For a small corpus, this is desirable. You can inspect each comparison, assert exact results, and create a reference baseline. The required lab uses this approach.

When collections grow, a full scan can become too slow or expensive for the latency budget. An **approximate nearest-neighbor** data structure searches fewer candidates using an index built from the vector geometry. It may be faster, but can miss the true nearest neighbor.

| Approach | Basic idea | Strength | Engineering cost |
|---|---|---|---|
| Exact flat scan | Compare the query against all eligible vectors | Straightforward, exact top-k baseline | Search work grows with the candidate set |
| HNSW | Navigate a multi-layer proximity graph | Useful recall/latency trade-off in many workloads | Memory, build/update work, index tuning |
| IVF family | Cluster vectors and search selected regions | Can reduce the search space | Training and query-time probe parameters |
| Quantized indexes | Store compressed representations or codes | Lower memory footprint | Approximation error, encoding and tuning |

These are **families of approaches**, not a recommendation to use one without measurement. Faiss documents the properties of `IndexFlat`, HNSW, IVF and quantized indexes. pgvector supports exact search by default and offers optional HNSW/IVFFlat approximate indexes. Such choices affect build time, memory, deletion behavior, and recall—not only query latency.

### A crucial metric distinction

**Index recall** asks whether approximate search returned the same neighbors as the exact reference. **Retrieval relevance** asks whether those neighbors actually help answer the user's question. A perfectly exact nearest-neighbor search can still surface irrelevant content if embeddings or source material are inadequate.

For an ANN benchmark, create a fixed query set, compute exact top-k results as ground truth *for the vector metric*, then measure recall of the approximate index against it. Separately, use human-labeled relevance judgments to evaluate the actual retrieval task. Module 03 will explore retrieval quality metrics more deeply.

## 5. Architecture: constructing and publishing a searchable index

```text
                  INDEXING PATH (offline or incremental)
 Source documents -> Parser -> Chunker -> Representation encoder
                                            |
                                            v
                                    Validate record schema
                                            |
                                            v
                              Upsert / delete / reconcile IDs
                                            |
                                            v
                              Persist, verify, publish index
                                            |
                +---------------------------+-------------------+
                |                                               |
                v                                               v
          Vectors / index                               Text + provenance
                |                                               |
                +--------------------+--------------------------+
                                     |
                                     v
                QUERY PATH (online)
 User query -> Compatible query encoder -> Allowed candidate scope
                                             |
                                             v
                                   Vector similarity search
                                             |
                                             v
                               Ranked passage IDs + source data
                                             |
                                             v
                      Later: assemble textual context for an LLM
```

The diagram intentionally separates **source preparation**, **representation**, and **index publication**. An index snapshot is a versioned artifact. The answering path should not need to parse PDFs or regenerate the entire document corpus for every user question.

A practical indexing workflow is:

1. **Read and identify sources.** Extract source ID, revision, ownership and permission information from authoritative systems.
2. **Prepare content.** Parse and chunk using recorded configuration.
3. **Generate representations.** Use a pinned encoder/prompt/preprocessing contract.
4. **Validate records.** Reject incorrect dimensions, non-finite components, missing provenance, or unsupported metadata.
5. **Reconcile IDs.** Upsert current chunks; identify and remove obsolete chunks for modified or deleted documents.
6. **Persist and verify.** Make the new searchable state durable, check integrity and query it using known test cases.
7. **Publish.** Route traffic to a known-good index version when readiness checks pass.

For a tiny local demo, these steps can happen sequentially in one process. In production they may require a staging collection, versioned aliases, transactional operations, or coordination with an external metadata store.

### Why idempotence matters

An ingestion job can be retried because of a timeout, a worker restart, or an operator rerun. Ideally, the repeated operation has the same final effect as one successful execution.

Our lab defines `upsert_batch` so that:

- a new stable ID inserts a record;
- an existing ID replaces the associated record;
- resending identical records changes neither snapshot nor revision;
- a batch containing invalid input changes nothing;
- all records are sorted deterministically before snapshot hashing.

An idempotent *final state* does not automatically guarantee safe distributed retries. A real system must also consider conflicting concurrent updates, revision preconditions, transaction boundaries, and whether the search index is eventually consistent.


> **Pause & retrieve:** Which contract prevents a query from using vectors from a different encoder?

## 6. Hands-on: a minimal persistent vector index

> **Reading session 2/3 · ~15 min** — Hands-on: a minimal persistent vector index. Focus on the examples and confirm the stated limitation before continuing.

The required lab uses **only the Python standard library**, with six hand-authored vectors in four dimensions. These vectors were chosen to make the ranking mechanics inspectable, not to claim that four numerical dimensions encode natural-language semantics.

### Project layout

```text
career-forge-rag-m02-c01-lab/
├── rag_index/
│   └── store.py             # vector record contract and index lifecycle
├── fixtures/
│   └── corpus.json          # synthetic documents, vectors, and queries
├── tests/
│   └── test_store.py        # contract, lifecycle and failure tests
├── run_lab.py               # reproducible demonstration
└── README.md
```

Run the demonstration:

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

You should see the first build create revision `1`, a second upsert leave the revision unchanged, queries return expected source IDs, and an encoder mismatch be rejected. The exact runtime and printed fingerprint prefix depend on the supplied fixture and code version; the project includes the reproducible output.

### Index configuration

The lab begins with the following contract:

```python
from rag_index.store import IndexSpec, VectorIndex

spec = IndexSpec(
    dimension=4,
    encoder_id="orion-demo-hand-vectors",
    encoder_revision="synthetic-v1",
    preprocessing_version="manual-labels-v1",
    metric="cosine",
)
index = VectorIndex("./scratch-index", spec)
```

The `encoder_id` deliberately declares a **manual synthetic vector representation**, not a real learned encoder. In a system using a pretrained embedding model, record the actual model name/revision and preprocessing configuration. A dimension check alone is insufficient.

### What an upsert really means

```python
new_record = {
    "source_id": "runbooks/outages",
    "source_revision": "rev-a",
    "chunk_index": 0,
    "content": "Incident response: restore degraded API service.",
    "vector": [0.95, 0.05, 0.0, 0.0],
    "tenant_id": "team-a",
    "document_type": "runbook",
}

index.upsert_batch([new_record])
```

The implementation computes the ID from `source_id` and `chunk_index`. If you repeat the same upsert, there is no state change. If you alter `content`, `source_revision`, or the vector while preserving that identity, the record changes and the index revision increases.

**Caution about library semantics:** The exact meaning of upsert, metadata replacement, and partial vector updates differs between vector stores and operations. Qdrant, for example, documents distinct operations for upserting entire points, updating vectors, and updating payloads. Do not assume that an SDK's `upsert` preserves fields omitted from a replacement document.

### Querying the stored data

```python
hits = index.search(
    [1.0, 0.0, 0.0, 0.0],
    tenant_id="team-a",
    top_k=3,
    document_type="runbook",
    query_encoder_id=spec.encoder_id,
    query_encoder_revision=spec.encoder_revision,
    query_preprocessing_version=spec.preprocessing_version,
)
for hit in hits:
    print(hit.source_id, round(hit.score, 4), hit.record_id)
```

The code first restricts candidates to the chosen tenant and document type, then computes cosine similarity over those eligible records. The returned IDs connect the numerical ranking to human-readable evidence and source revisions.

The score says how aligned the supplied vectors are under cosine similarity. It is **not** a calibrated probability of answer correctness, and the synthetic values do not demonstrate real semantic search quality.

### Persisting and reloading

```python
reopened = VectorIndex("./scratch-index", spec)
print(reopened.revision)
print(reopened.count(tenant_id="team-a"))
```

If a snapshot exists, the lab validates its checksum, schema version, representation contract and records before accepting it. If the expected encoder changes, reopening fails rather than silently mixing incompatible representations. This is a **fail-closed representation check**.

The lab writes a canonical JSON snapshot to a temporary file, flushes it, and atomically replaces the previous path on a local filesystem. This means a failed replacement should leave the previous snapshot in place. A test injects an `os.replace` failure to verify that behavior.

What this **does not** guarantee: safe concurrent writers, cross-database transactions, distributed recovery, infinite durability on every storage backend, or protection against malicious tampering. A SHA-256 checksum detects accidental corruption; without authenticated integrity it is **not a security boundary**. The demo rewrites the entire snapshot for every changed batch, which is intentionally unsuitable for large workloads.

## 7. Updating, deleting and keeping source state consistent

Indexing is not a one-time action when the underlying knowledge changes. Think in terms of **source lifecycle events** rather than only new vectors.

| Source event | Required index behavior | Common mistake |
|---|---|---|
| New document | Create chunk IDs and index current versions | Missing metadata or duplicated IDs |
| Modified text, same chunk layout | Update affected records and vectors | Updating text but retaining stale embeddings |
| Modified chunk layout | Upsert current chunks **and delete obsolete IDs** | Leaving old chunks searchable |
| Removed document | Delete all indexed chunks for that source | Assuming deletion from object storage also deletes vectors |
| Permission changed | Reconcile policy metadata and verify query enforcement | Reusing outdated access labels |
| Encoder version changed | Build a compatible new index, evaluate, then switch | Comparing vectors from incompatible spaces |

The lab demonstrates individual record deletion; it deliberately does **not** implement full document-level reconciliation. A production ingestion worker should maintain an authoritative mapping such as `(source_id, source_revision) -> set(record_ids)` and compare the old and new sets during publication. You should also consider whether reads need to see a consistent source revision while updates are in progress.

### Rebuilds versus incremental updates

**Full rebuilds** are conceptually simple: read known sources, process with a pinned configuration, write a fresh index, validate, and publish. They can be costly for large corpora but make rollback and reproducibility easier.

**Incremental indexing** avoids recomputing unchanged sources. It requires change detection, deletes, retry handling, and careful source-to-index reconciliation. A change-data-capture stream or source revision might drive the process. Incremental indexes are not automatically more correct or cheaper; the engineering complexity must justify itself.

### Migrating the representation contract

Suppose you move from embedding model `encoder-v1` to `encoder-v2`. Even if the output dimension stays constant, your safe default is to treat them as distinct spaces. A practical migration plan:

1. Keep `encoder-v1` serving traffic.
2. Create a separate `encoder-v2` collection or versioned index.
3. Re-encode the corpus and queries using the new contract.
4. Run index-integrity tests and relevance evaluations against both versions.
5. Switch traffic through a controlled routing/alias mechanism.
6. Preserve a rollback window and remove old resources only after verification.

This is often called a **blue–green indexing** approach. It lets you compare outcomes without mutating a live collection into an ambiguous mixture of representation spaces. Production data retention and permission obligations still apply to both versions.

## 8. Metadata: useful filters, but not a substitute for authorization

Metadata connects retrieval to business meaning: document type, source, timestamps, version, language, and potentially access-control labels. In a vector database these attributes may be called a **payload** or **document metadata**.

For our example, `tenant_id="team-a"` and `document_type="runbook"` narrow the set of records searched. Applying a candidate restriction *before* ranking has a different effect from searching all records and discarding unauthorized results afterward. The latter can waste retrieval slots and, depending on implementation, create leakage risks.

However, the lab receives the `tenant_id` directly from its caller. It has no authenticated user session, policy decision point, or audit log. **A malicious caller could simply claim to be another tenant.** The filter is a demonstration of **scoped retrieval**, not a production-grade authorization mechanism.

In a real service, derive the tenant and permissions from a trusted authorization layer, protect metadata changes, enforce permitted partitions within the data platform, and test negative access cases. Review capabilities such as row-level security, isolated collections, database-side filtering, and tenant-specific namespaces according to your threat model.

**Chapter boundary:** This chapter introduces metadata as part of a record contract. `rag.m02.c03 — Metadata Filtering and Retrieval Scope` will explore filtering semantics, candidate selection, and authorization boundaries more deeply.

## 9. Choosing storage and index technology

The right choice depends on query volume, database operations, deployment constraints, metadata needs, reliability expectations and team expertise—not on a generic claim that one vector database is best.

| Option | Appropriate starting scenario | Trade-offs to investigate |
|---|---|---|
| Python + local snapshot (this lab) | Learn invariants, test exact ranking, explore failure behavior | No concurrency or production durability guarantees; full rewrite per update |
| Faiss | Specialized high-performance vector index within a larger application | You must design surrounding persistence, metadata, access control and lifecycle |
| Chroma | Developer-oriented collection and retrieval workflows | Check current persistence/client versions, deployment and operational features |
| PostgreSQL + pgvector | Teams that already operate PostgreSQL and want integrated structured data | Index parameters, filtering behavior, workload-dependent query costs |
| Qdrant | Dedicated vector retrieval system with point IDs and payloads | Service operations, collection/index configuration, access control and migrations |

Faiss documents exact flat indexes and approximate families such as HNSW and IVF. pgvector documents that the default exact nearest-neighbor search can be supplemented with ANN indexes, which trade recall for speed. Qdrant documents its point model as vectors plus optional payload and explicit update operations. These primary references are useful because product APIs and defaults evolve.

### Decision example: a small internal documentation assistant

Suppose a service has a few thousand chunks and low query traffic. Before operating a new distributed cluster, an engineer could benchmark exact vector search inside an existing database or a simple local setup. Measure whether top-k quality, latency and operational requirements are already met. If exact search misses the latency target, evaluate ANN indexes against the exact baseline.

A different service with tens of millions of vectors, frequent writes, strict isolation and independent retrieval scaling may justify a dedicated vector platform. This is an architectural hypothesis, not a universal threshold; profile your actual workload and infrastructure.

### Test the storage layer as a contract

At a minimum, include tests for:

- schema validation and rejection of incorrect vector dimensions;
- model/revision mismatches even when dimensions match;
- stable record IDs and duplicate-free reruns;
- explicit updates, deletions and obsolete chunk cleanup;
- fixed-query rankings after save/reload;
- constrained retrieval for permitted data and negative tests for forbidden data;
- corruption handling, failed writes and restore behavior;
- migration to a new encoder/index version;
- consistency under concurrent updates, if the chosen platform supports them.

Our educational lab covers the subset it claims: **single-process persistence and fixed-query behavior**, not concurrent production correctness.


> **Pause & retrieve:** What state must survive a crash during index publication?

## 10. Production notes: reliability, observability and cost

> **Reading session 3/3 · ~15 min** — Production notes: reliability, observability and cost. Focus on the examples and confirm the stated limitation before continuing.

### Reliability

**Partial writes:** Build or stage new data before publishing, and avoid exposing partially initialized collections. A single atomic local-file replacement helps in the demo, but distributed systems require other coordination mechanisms.

**Change propagation:** Decide how much staleness is acceptable. Record source version and index publication version, and detect when the two diverge.

**Deletions and retention:** A retrieval index is another copy or derivative of source information. A deletion request may require removing embeddings, cached passages, snapshot backups, and old index versions according to the system's retention policy. Deleting a record from the live index does not automatically remove every historical copy.

**Recovery:** Test restoration on a clean environment. Checksums help detect corruption; backups, write logs, and disaster recovery are separate requirements. A snapshot that can be opened is not necessarily a snapshot that contains the correct authorized content.

**Concurrent writers:** The demo has no multi-process lock. Two processes opening the same path may overwrite each other's revisions. A real service needs transactions, optimistic concurrency, coordination or a database that implements those guarantees.

### Observability

Track successful and failed indexing operations, `source_id`, source revision, index/encoder version, vector dimension, record counts, deletion counts, last successful publication, storage size, query latency, read errors and the number of results returned after scoping. Avoid logging confidential passages or raw queries unnecessarily.

For ANN systems, add index build duration, memory usage, approximate-to-exact recall on a representative test set, query latency percentiles and filter selectivity. For RAG quality, keep retrieval relevance evaluations distinct from infrastructure availability metrics.

### Security and privacy

Treat indexed content and derived vectors as data assets. Protect the index, backups, query logs, and metadata. Verify source permissions at ingestion **and** retrieval; permissions can change after indexing. Apply least privilege to update/delete operations, limit which sources the ingestion pipeline trusts, and ensure that a user cannot select an arbitrary tenant merely by modifying a request parameter.

### Cost and performance

The main cost drivers include embedding generation and regeneration, ingestion writes, index build time, RAM/storage footprint, network and service availability, and query compute. Exact full scans are easy to reason about but their work increases with the candidate count. ANN trades some retrieval precision for speed and often memory/build complexity; quantization can reduce storage while introducing approximation error. Choose a strategy using benchmark evidence rather than a single recommendation from a tutorial.

## 11. Reading the lab results correctly

The fixture contains six synthetic passage records: five belong to `team-a` and one to `team-b`. Their four-dimensional vectors are manually chosen so an outage-like vector ranks the outage runbook highly and a billing-like vector ranks the invoice FAQ highly.

The output confirms:

1. The initial indexing operation creates revision 1.
2. Repeating the same batch in a different order is a no-op; the revision and fingerprint do not change.
3. Reopening from disk preserves records and model configuration.
4. Fixed synthetic queries retrieve the expected source IDs under exact cosine scoring.
5. The runbook filter restricts `team-a` candidates before scoring and returns no `team-b` records.
6. Updating source revision and content preserves the stable chunk ID.
7. Deleting that ID removes it from future scoped lookup.
8. A query declaring a different encoder ID fails before search.

The test suite additionally checks invalid vectors, duplicate IDs, snapshot corruption, representation mismatches, idempotence, and simulated failed replacement. It does not measure ANN quality, real model embeddings, data-plane authorization, or distributed failure recovery.

**What this proves:** the implemented small-store contract behaves consistently for the covered cases. **What this does not prove:** that a new vector DB will automatically improve the assistant's answer quality. The next retrieval and evaluation chapters will establish the remaining evidence.

## 12. Knowledge check and practical exercises

**Question A — Identity versus version.** If chunk 0 of `runbooks/outages` changes content but retains its source ID and position, which fields should remain stable and which should change? Explain why a model change deserves a separate index version.

**Question B — Index type.** Why is an exact flat scan a useful test oracle for an ANN index? Does exact nearest-neighbor recall guarantee a source passage is relevant to the question?

**Question C — Persistence.** What is the difference between a deterministic snapshot hash, a cryptographically authenticated backup and an actual database transaction? Which properties does the lab provide?

**Question D — Security.** The demo hides `team-b` records when given `tenant_id="team-a"`. Why is this insufficient to enforce access control for users of a web API?

**Practical exercise 1 — Required.** Run `run_lab.py` and all unit tests. Record the revision sequence and identify the test that verifies no duplicates on repeated indexing.

**Practical exercise 2 — Required.** Change the source revision and vector of one record, then reload the store. Report whether its record ID changed. Show why querying with a different encoder revision fails.

**Practical exercise 3 — Required.** Add a synthetic `team-b` record that is even closer to an outage query than any `team-a` record. Run a `team-a`-scoped query. Explain the difference between a scoped candidate set and an authorized user identity.

**Practical exercise 4 — Required.** Sketch a source-to-chunks reconciliation algorithm for a document that changes from four chunks to two. Identify the old IDs to remove and the condition that must be met before publishing the new index.

**Practical exercise 5 — Optional.** Choose Chroma, pgvector or Qdrant. Use its official documentation to propose a schema equivalent to the lab and an update/delete sequence. Do not claim the SDK API has been validated unless you actually run and test the integration.

**Practical exercise 6 — Optional.** Draft a one-page architecture decision record comparing an exact index and HNSW for a growing corpus. Specify the planned test dataset, latency objective, index recall target, update frequency and rollback strategy. Hypotheses must be clearly labeled as such.

### Exit gate: evidence required

To pass this chapter, the student should submit:

- A passing lab run and unit-test output from a clean checkout.
- A schema diagram or table showing stable IDs, source revisions, vector compatibility, content and metadata.
- A demonstration of idempotent upsert, update, delete and reload.
- A short note distinguishing **integrity checks**, **persistence**, **authorization**, and **multi-writer consistency**.
- A production index-migration plan with at least one quality and one reliability check.

## 13. Summary and the next chapter

A vector index is a **versioned retrieval asset**, not just a container of numeric arrays. Good design preserves source identity and update semantics, records the representation contract, validates persistence, and treats deletion and authorization as first-class concerns.

Exact nearest-neighbor search gives an interpretable baseline. ANN indexes can improve search speed at scale, but they introduce recall, memory and operational trade-offs. Different stores provide different guarantees and update APIs. Stable IDs and source revisions matter because indexed knowledge changes over time.

The required lab makes the lifecycle concrete using a real exact cosine scan and a deterministic persisted snapshot. Its simplicity is intentional, and its limits are explicit: no neural embeddings, no production database, no secure authentication, and no concurrency guarantees.

In **`rag.m02.c02 — Semantic Search and Score Interpretation`**, we will build on this index to examine query encoding, top-k result interpretation, distance/similarity conventions, score distributions and failure modes. Then `rag.m02.c03` will go deeper on retrieval scope and metadata filtering.

---

## Glossary

| Term | Meaning |
|---|---|
| Vector index | Search structure or access path over stored vectors |
| Vector store/database | System that manages vectors and their retrieval lifecycle, with varying storage and operational capabilities |
| Exact nearest neighbor | Finds the nearest vectors under the defined metric without approximation |
| ANN | Approximate nearest-neighbor method that may trade recall for speed |
| HNSW | Hierarchical Navigable Small World graph-based ANN family |
| IVF | Inverted-file index family that searches selected vector partitions |
| Payload / metadata | Attributes stored alongside a vector, such as source, tenant and document type |
| Stable ID | Deterministic identifier used to address the same logical record across runs |
| Upsert | Insert or update a record by its ID; exact replacement semantics are product-specific |
| Idempotent | Repeating the same operation yields the same intended final state |
| Source revision | Version of the upstream content represented by an indexed record |
| Encoder revision | Version of the representation method used for stored and query vectors |
| Schema version | Version of the persisted record and snapshot format |
| Snapshot | Materialized stored representation of index state at a point in time |
| Checksum | Digest used to detect ordinary accidental corruption; not necessarily authenticated |
| Reconciliation | Updating/deleting index records so they reflect authoritative source state |
| Index recall | Agreement of approximate search results with the exact nearest neighbors |
| Query scope | Subset of records eligible for a search under declared constraints |

## References and source provenance

### User-provided course material (S3)

- **`Production-RAG.txt`**, approximately **1:01:03–1:27:00**, introducing vector databases through a Chroma-based architecture, persistence, document metadata and query/vector interactions. This material provides the instructional backbone for the chapter.
- Earlier passages at approximately **55:20–1:00:55** cover vector-store contents, the role of document/query embeddings, and representation compatibility.
- **Editorial clarification:** The source sometimes describes stored embedding arrays as though they directly become LLM prompt context. This chapter distinguishes vectors used for **retrieval ranking** from the **retrieved text passages** normally supplied to generation. It also avoids treating any vendor-specific implementation or performance claim as universal.

### Primary technical documentation (S1; reviewed 2026-11-24)

1. **Faiss — Faiss indexes.** Describes exact flat indexes and ANN techniques, including HNSW and IVF: https://github.com/facebookresearch/faiss/wiki/Faiss-indexes
2. **Faiss — Guidelines to choose an index.** Trade-offs among flat and approximate indexing: https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index
3. **Qdrant — Points.** Point ID, vectors and update semantics: https://qdrant.tech/documentation/concepts/points/
4. **Qdrant — Payload.** Metadata/payload concepts: https://qdrant.tech/documentation/concepts/payload/
5. **pgvector — README.** Exact search by default; HNSW and IVFFlat choices; filtering behavior: https://github.com/pgvector/pgvector
6. **Chroma — Introduction.** Collections, metadata and vector retrieval: https://docs.trychroma.com/

### Original learning assets (S4)

The Orion technical-documentation corpus, manual four-dimensional vectors, stable-ID demonstration, JSON snapshot implementation, tests, examples and exercises were written for this chapter. The fixture is **synthetic**; numerical rankings are repeatable local demonstrations, **not** field benchmarks.

**Verification status:** source mapping confirmed, primary documentation checked, and required standard-library lab tested on 2026-11-24. Production vendor SDK integrations and an ANN benchmark were **not** executed and must not be presented as validated outcomes.
