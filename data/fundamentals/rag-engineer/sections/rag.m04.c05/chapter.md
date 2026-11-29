---
id: rag.m04.c05
guide: production-rag
module: rag.m04
title: Freshness, Upserts and Index Lifecycle
subtitle: Keep retrieved knowledge aligned with a changing source of truth
level: intermediate
kind: operations
priority: recommended
estimated_read_minutes: 55
estimated_lab_minutes: 95
prerequisites:
- rag.m02.c01
recommended_background:
- rag.m01.c03
- rag.m01.c04
- rag.m03.c05
learning_objectives:
- Distinguish source freshness, index visibility, and erasure responsibilities.
- Build versioned upserts, tombstones, idempotent replay, and coherent publication.
- Test interrupted updates and determine which changes require re-encoding.
- Design rollback, audit, revalidation, and data-retention operations.
source_topics:
- RAG-15
source_coverage: partial
verification_status: transcript-reviewed-and-primary-references-checked
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m04.c05/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m04.c05.zip
source_original_sha256: efd4c19602f2812880d4ef9da1374a9416e52f41878622ba1e9ed3fafe04db9f
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m04.c05.md
---

# Freshness, Upserts and Index Lifecycle

> **Engineering question:** Your RAG assistant answered correctly yesterday. Today a runbook was edited, access was revoked, and an old policy was deleted. What must happen before the assistant can safely use the updated knowledge—and how do you know the index is still consistent?

A technical documentation assistant answers an incident question using a recovery runbook. The following morning, an engineer replaces that runbook: the old restart procedure is no longer correct, and the new process involves credential rotation. A pipeline successfully writes the new source document, but the search index still contains yesterday's text. A user asks about the incident and receives a citation to the obsolete procedure.

This is not a failure of cosine similarity or the prompt. It is a **lifecycle failure**: the index is behind the authoritative source. A stale answer can look beautifully grounded because the outdated document really does support it. Citation checks alone will not detect that the cited revision should no longer be used.

A second scenario is more urgent. An employee loses permission to view a confidential policy. If retrieval continues to expose the cached chunk until a scheduled reindex runs, the assistant is operating on obsolete authorization information. Waiting for the next embedding job is not an acceptable access-control strategy.

This chapter turns indexing into an operational discipline. You will distinguish changes to a source from changes to its representation, build an idempotent update workflow, remove obsolete chunks, publish coherent index generations, test incomplete publication and define what “deleted” actually means. The lab uses real file persistence and version-aware query checks, but **synthetic documents and deterministic hashed lexical features—not neural embeddings or a managed vector database**. The distinction is intentional: the goal is to observe the lifecycle contracts without network costs or opaque services.

---

## 1. Learning outcomes, prerequisites and source boundaries

By the end of the chapter, you should be able to:

1. Distinguish source freshness, index visibility, and erasure responsibilities.
2. Build versioned upserts, tombstones, idempotent replay, and coherent publication.
3. Test interrupted updates and determine which changes require re-encoding.
4. Design rollback, audit, revalidation, and data-retention operations.

**Required prerequisite:** Vector Indexes, Metadata and Persistence (M02/C01). Helpful background: Document Ingestion, Parsing and Provenance (M01/C03), Chunking Strategies and Context Boundaries (M01/C04), and Root-Cause Analysis and Reproducible RAG Experiments (M03/C05). The lab is standalone.

**Assessment evidence:** Run the supplied experiment, submit `results.json`, explain the behavior of a metadata-only update and a failed publish, prove that the deleted runbook is absent from current search results, and submit a one-page production design covering change detection, access revocation, reindexing and historical-data cleanup.

### 1.1 What the original course teaches—and what we add

In the supplied `Production-RAG.txt`, **[2:10:35–2:13:20]**, the instructor builds a hybrid retriever with a lexical BM25 component and a vector component. At **[2:11:24–2:12:18]**, the sample BM25 retriever is rebuilt when documents are added. This is a valid operational observation about **that in-memory retriever implementation**: if its index is constructed from a list and lacks a mutation API, adding new documents requires reconstructing the component. The excerpt also introduces production considerations for a hybrid index.

However, the statement that “BM25 doesn't support incremental updates” must not be generalized to every BM25-based search engine. BM25 is a **ranking function**, not a storage engine or a universal update contract. Lucene-based engines support document update and deletion operations; Elasticsearch exposes indexing and update APIs. Whether an update triggers a segment rewrite, immediate visibility, a refresh or an index rebuild depends on the implementation [2, 3].

The transcript gives **partial coverage** of lifecycle management. It does not specify delete propagation, tombstones, embedding-version migrations, index-generation swaps, source-of-truth permission checks, crash recovery or historical retention. Those are explicit **editorial engineering extensions**, checked against vendor documentation and demonstrated using an original deterministic fixture [1–8]. We do not claim the transcript independently proves them.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Separate the source of truth from the search index → Deletion, tombstones and resurrection prevention | ~16 min |
| 2 | Publish coherent generations instead of serving half-built indexes → Practical lab — Versioned index lifecycle | ~15 min |
| 3 | Observe freshness, convergence and deletion separately → Summary and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Separate the source of truth from the search index

> **Reading session 1/3 · ~16 min** — Separate the source of truth from the search index. Focus on the examples and confirm the stated limitation before continuing.

A search index is a **derived representation** of source data. It is not necessarily the authoritative record. Imagine a document database containing the following source object:

```json
{
  "tenant": "atlas",
  "document_id": "ops-runbook",
  "version": 2,
  "deleted": false,
  "roles": ["ops"],
  "text": "Credential rotation runbook: revoke old service tokens..."
}
```

The retrieval index might still hold an entry from version 1:

```json
{
  "source_id": "ops-runbook",
  "source_version": 1,
  "chunk_id": "...",
  "text": "Recovery runbook: restart the cache service..."
}
```

Both records can be well-formed. The retrieval index is nonetheless stale. A system must decide whether to serve the older version temporarily, hide it, synchronously refresh it, or block the request. That is an explicit product and safety decision—not an embedding-model feature.

The **source of truth** may be a transactional database, content-management system, Git repository or document store. It carries document identity, current revision and access policy. The **index** carries derived chunks, terms, vectors, retrieval metadata and lookup structures. Treat the relationship as a projection:

```text
Authoritative source
    |
    | change event / scheduled scan / CDC
    v
Change detection + source revision validation
    |
    v
Extract -> Normalize -> Chunk -> Feature computation
    |
    v
Build or update retrieval projection
    |
    v
Validate -> Publish -> Search visibility
    |
    v
Authorized query + current-source checks
```

In a basic tutorial, the source and index may live in one process. In production, they can be distinct services with different consistency, durability and failure characteristics. A successful database transaction does not imply that an asynchronous indexer has caught up. Likewise, a search-engine acknowledgment can differ from the moment the update becomes searchable [1, 4].

### 2.1 Four meanings of “fresh”

The word *freshness* is frequently overloaded:

| Dimension | Question | Example of failure |
|---|---|---|
| **Source freshness** | Was the authoritative document updated? | A CMS change was never committed |
| **Index freshness** | Does the index reflect that revision? | Old chunk still indexed |
| **Serving freshness** | Can the search endpoint see the new generation? | Update acknowledged but not searchable |
| **Authorization freshness** | Are current permissions enforced at read time? | A revoked user still retrieves cached text |

None implies the others. A well-designed service records them separately. **Index lag** can be measured as the age of the oldest unindexed source change, the difference between observed source and indexed watermarks, or time from source commit to verified search visibility. Each definition should be explicit in telemetry and acceptance tests.

### 2.2 Two different deletion promises

*Not retrievable* means the active search path will not return the document. *Physically erased* means the bytes no longer remain in indexes, previous snapshots, caches, logs, exports, backups or retained replicas within the applicable scope. The former can be a near-term serving invariant; the latter is a separate retention and data-erasure process. Never equate the two.

---

## 3. Choose document and chunk identities that survive changes

An index update requires a stable way to identify *what is being replaced*.

At the source layer, a useful key is `(tenant_id, source_document_id)`. A URL alone may not be stable: resources move, paths change and two tenants can use the same filename. A separate source ID represents continuity across title changes. A source version or monotonic event sequence represents progression.

At the chunk layer, a simple starting key is `(tenant_id, source_id, paragraph_index)`. This key is convenient for the lab, because its lookup identity is stable when the content of an existing paragraph changes. It has a caveat: inserting a paragraph at the beginning shifts later indices. For large evolving documents, anchors based on section IDs or stable source structure may reduce churn. Content hashes can detect equality but do not replace source IDs: identical paragraphs in different documents should retain independent provenance and access policies.

A useful index record has fields such as:

| Field | Purpose |
|---|---|
| `tenant_id`, `source_id` | Source-scoped identity |
| `source_version` | Reconcile which revision was indexed |
| `content_hash` | Detect source text changes |
| `chunk_id`, `chunk_index` | Identify the derived passage |
| `encoder_id`, `chunker_version` | Identify representation compatibility |
| `metadata`, `access_labels` | Attribute retrieval and scope decisions |
| `generation_id` | Identify the published index snapshot |

A content hash is an integrity and change-detection tool, **not an authorization token**. A hash alone cannot tell you who is allowed to view a document or whether its newer revision has been deleted.

### 3.1 Identity is not deduplication

Two departments may store an identical policy excerpt. You may reuse a computed vector for equal text under the same encoder to reduce computation, but you must not merge the **retrieval identities** if those excerpts have distinct owners, expiration dates, citations or permissions.

In the lab, the Atlas and Zenith tenants deliberately contain identical recovery-runbook text. Feature computation is reused for identical text, but the index stores separate chunks and search results remain tenant-scoped. This is computational reuse—not logical document deduplication across security boundaries.

### 3.2 What a version must mean

A source revision should increase monotonically for a given source identity. The lab requires a positive integer `version` and rejects an older update once a newer one is known. An exact replay of the same payload and version is idempotent. An attempt to reuse the same version with different content is a conflict.

This strategy prevents a delayed event from overwriting a newer document. It does not solve distributed ordering by itself. Real content systems may emit timestamps, sequence numbers, logical clocks or transactional change streams. Pick an ordering source whose guarantees are documented, then test duplicate delivery, reordering and retries.

---

## 4. Upserts are a contract, not just an API method

An **upsert** creates a record if it does not exist or updates it if the key exists. That description leaves several questions unanswered: Is the operation conditional on a version? Does it replace the complete object or merge fields? Is it asynchronous? When does a query see it? Does a delete race with it?

For example, Qdrant documents point upserts in which an existing point ID is overwritten, while exposing options related to waiting and write ordering [1]. Azure AI Search indexers use source-specific change detection to discover modified documents [4]. In Elasticsearch, an update may still require internal reindexing of the affected document [3]. These are not interchangeable consistency contracts.

Our educational source ledger applies a stricter version rule before building index chunks:

```python
# Simplified form; see lifecycle.py for validation and persistence.
if incoming_version < stored_version:
    raise LifecycleError("stale source event rejected")
if incoming_version == stored_version:
    if incoming_payload == stored_payload:
        return "noop"       # idempotent event replay
    raise LifecycleError("conflicting event at same source version")
write_authoritative_record(incoming_payload)
```

The *exact same* update should be safe to process twice. The *older* update must not silently replace a newer one. A duplicate that carries conflicting payload should be investigated rather than accepted because “last write wins” is convenient.

### 4.1 Five classes of change

| Source change | Required index action | Need to recompute the representation? |
|---|---|---|
| New document | Create derived chunks and publish | Yes, unless identical compatible features can be reused |
| Text edited | Replace affected chunks and remove obsolete ones | Usually for changed chunks |
| Metadata-only edit | Refresh metadata and version mapping | Not necessarily, unless metadata is embedded or changes chunking |
| Access-policy edit | Update or gate permissions immediately | Not necessarily, if permissions are separate from feature text |
| Encoder or chunker changed | Build a compatible representation/generation | Usually yes; a chunker change can alter all boundaries |

This table assumes metadata and permissions are **not included in the embedded text**. If the indexing representation includes document titles, headings, generated context or metadata prefixes, changing those fields can invalidate the embeddings. Always define the **feature-input contract** rather than assuming a metadata update is universally free.

### 4.2 Dependency-aware invalidation

Define a feature key that identifies exactly what went into a computed representation:

```text
feature_key = hash(encoder_identity, normalized_feature_input)
```

For a neural embedding service, `encoder_identity` should include the model and relevant configuration, dimension, preprocessing version and any other changes that can alter the output. In the lab it is a synthetic label combined with passage text. The lab's `feature_vector()` hashes tokens into 16 numeric buckets; it performs **no neural inference**. The key idea still transfers: identical feature input under an identical, compatible encoder need not be recomputed merely because a document title or access role changed.

Two additional subtleties matter. First, a content change may split one former chunk into several new chunks, leaving obsolete chunk IDs to remove. Second, an old chunk ID can remain the same while its content changes. Counting only removed IDs does **not** measure the number of changed passages. Compare the complete source and representation fingerprints if you need that statistic.

---

## 5. Deletion, tombstones and resurrection prevention

Deletion is a source event, not a missing row to be ignored. Consider a polling indexer that lists files in a directory. A file is removed. If the indexer only upserts files it finds, the old document may live in search results indefinitely. **Absence is not automatically propagated as deletion**.

A **tombstone** is an explicit, versioned record asserting that a source identity has been deleted. It provides evidence that consumers should remove the related chunks and reject delayed older updates. In the lab, the tombstone remains in the source ledger with `deleted: true` and a newer version, even after the active index is rebuilt without the document's chunks.

```text
Source version 1: legacy-handbook exists
        |
        v
Delete event version 2: tombstone is written
        |
        +--> Query-time source gate hides it immediately
        |
        v
Next index publication omits its chunks
        |
        v
Late version 1 upsert arrives -> rejected
```

A production crawler needs its own reliable change/deletion signal. In Azure AI Search, for example, indexers can use change tracking and soft-delete policies for supported data sources; a reset alone does not necessarily remove orphaned records [4, 5]. A system with a push-based indexer needs an explicit delete operation or equivalent reconciliation mechanism.

### 5.1 What if the indexer is unavailable during a deletion?

A search service should not rely on a background embedding worker to revoke access to sensitive source material. The lab demonstrates a **read-time source-of-truth gate**: a search hit must still correspond to a current, undeleted source version, in the correct tenant, with a role allowed at the time of the request. After a tombstone, the old index generation may remain on disk, but the query layer refuses to return the record.

This favors confidentiality and freshness over availability. While a changed source is awaiting reindexing, the assistant may have to say that verified evidence is temporarily unavailable. An alternate product could allow limited stale reads for public, low-risk information, but that must be explicit and must never override revocation or confidential-data restrictions.

The lab implements this gate against local JSON data, not a real IAM service. In a deployed system, role claims must be derived from verified authentication, and all retrieval paths—including caches, rerankers and citation endpoints—must enforce equivalent current policy.

### 5.2 Retention and removal from historical generations

The lab's generations are immutable JSON files. New publication removes a deleted document from the **new active generation**; it does not automatically erase old generation files. This is useful for understanding rollback, but it is intentionally insufficient for privacy-preserving erasure.

An operational design needs a documented policy for retiring snapshots and purging or redacting historical storage. Backup retention, replicated caches and downstream traces may have their own deletion processes and legal constraints. A rollback must never re-enable data made inaccessible by a later tombstone or access revocation. Treat access rules as an independent, current source of truth even when indexing generations are restored.

---


> **Pause & retrieve:** When may metadata change without regenerating representations?

## 6. Publish coherent generations instead of serving half-built indexes

> **Reading session 2/3 · ~15 min** — Publish coherent generations instead of serving half-built indexes. Focus on the examples and confirm the stated limitation before continuing.

Imagine updating a hybrid RAG system in place. The lexical index is rebuilt from revision 12 while the vector index still reflects revision 11. A query runs between those writes and combines contradictory representations. Even when each component is individually healthy, the **combined retrieval snapshot is inconsistent**.

One approach is **blue/green publication**:

```text
                  +--------------------------+
Source revision ->| Stage generation B       |
                  | derive + validate chunks |
                  +------------+-------------+
                               |
                          checks pass?
                               |
                       atomic pointer swap
                               |
                     Search -> generation B

Search -> generation A (while B is staged)
```

The new collection or generation is built and checked before a routing alias or pointer changes. Qdrant documents atomic alias changes that can be used to switch collections after a rebuild [6]. The local lab models the concept with immutable generation files and an active-pointer JSON file replaced atomically on one filesystem.

### 6.1 Stage, verify, switch

A disciplined publication process is:

1. Capture the authoritative source revision or watermark that the generation represents.
2. Build all necessary projections using compatible tokenizer, chunker and encoder configurations.
3. Validate schema, source counts, document identities, access metadata, expected deletes and representative query results.
4. Record a generation identifier and integrity checksum.
5. Check that the source snapshot has not changed unexpectedly while staging, or explicitly define how later changes will be processed.
6. Switch the active generation using a supported atomic mechanism.
7. Verify read visibility and monitor error/latency/freshness metrics.
8. Retire old generations according to a retention and erasure policy.

If publication fails before the pointer switch, the previous coherent generation remains active. The lab simulates that failure explicitly. Its query-time version gate still hides records whose authoritative source has been edited or access-revoked while a new generation is pending.

### 6.2 The consistency scope must be documented

The local lab's atomic file replacement is **not** a distributed transaction. It assumes one process and one writer, and it does not provide multi-node consensus, transactional snapshots across independent databases, filesystem-directory durability guarantees or production recovery orchestration. A real system may need optimistic concurrency control, a transactional outbox, idempotent worker messages, alias semantics, replica visibility checks and a retry strategy.

The central invariant is conceptual: **search results should come from a coherent, declared representation, and any newer critical source restriction must take precedence over that representation**.

---

## 7. Incremental indexing versus full reindexing

Not every source edit should trigger a complete corpus rebuild. At the same time, incremental work is not always the simplest or safest migration strategy.

| Approach | Good fit | Advantages | Risks |
|---|---|---|---|
| Incremental upsert/delete | Frequent small source changes | Lower average compute and ingest latency | Reordering, orphaned chunks, partial propagation |
| Scheduled whole-index rebuild | Small or stable collections | Simple reconciliation; restores derived state | Higher cost and temporary duplicate storage |
| Blue/green full migration | Encoder, chunker or index-schema changes | Compatible, rollback-friendly generations | Full corpus cost, extra storage, cutover validation |
| Hybrid: incremental + periodic audit/rebuild | Continuously updated production corpora | Operational efficiency plus drift correction | More moving parts, requires careful metrics |

The lab rebuilds a small immutable snapshot during every `publish()` call, **but reuses unchanged feature computations**. It is a hybrid educational implementation: whole-snapshot publication for simplicity, content-aware feature reuse for demonstration. It does not implement an incremental ANN graph or a mutable Lucene index. Make that distinction clear when mapping the lesson to actual infrastructure.

### 7.1 Encoder changes need a representation migration

Suppose version A of a model produces 384-dimensional embeddings and version B produces 768-dimensional embeddings. The two sets are not interchangeable. Even two models with the same dimension can map text to incompatible spaces. A safe migration builds and evaluates a new representation and switches traffic only after compatibility checks. Qdrant's documentation specifically describes creating a new collection and changing its alias when switching embedding models [6].

In the lab, changing the synthetic encoder tag forces all six current feature vectors to be recomputed. Repeating publication with the same tag reuses the six vectors and produces no new generation. This illustrates **cache invalidation by representation identity**; it does not quantify the cost or quality of any real embedding model.

### 7.2 Chunker changes can be as consequential as model changes

Changing overlap, text normalization or section-boundary rules may alter both the number and content of chunks. That affects citations, source offsets, embeddings, memory usage and relevant-document judgments. Preserve a `chunker_version` and, where possible, rebuild into a new generation. If your relevance labels point to chunk IDs rather than stable source spans, you may also need to migrate the evaluation fixtures or re-adjudicate them.

### 7.3 Why “update the document” is insufficient

An updated document can shrink from five chunks to two. If the pipeline only upserts the new two, the old three may remain searchable. A correct implementation reconciles the **entire set of chunk identities associated with that source**. In a whole-snapshot build, omitted chunks disappear from the active generation. In an incremental store, delete-by-source, deterministic chunk IDs and a manifest of previous chunks can achieve the same logical result—provided deletion becomes visible before results are served.

---

## 8. Practical lab — Versioned index lifecycle

The mandatory lab requires only Python's standard library. There is no installation of external packages, neural model download, API key or cloud service.

```bash
unzip career-forge-rag-m04-c05-lab.zip
cd career-forge-rag-m04-c05-lab
python3 -m unittest discover -s tests -q
python3 run_lab.py --output results.json
```

The code is intentionally split into: `lifecycle.py` (source ledger, snapshot publisher and read gate), `run_lab.py` (a reproducible sequence), `fixtures/source-fixture.json` (invented documents), `tests/test_lifecycle.py` (contracts) and `results.json` (recorded evidence).

### 8.1 Understand the model before running it

The initial fixture contains five invented source documents from two fictional tenants. Several documents contain multiple paragraphs, producing eight initial chunks. The retrieval operation uses deterministic **lexical token overlap**. The module separately computes 16-dimensional hashed lexical vectors to illustrate caching and encoder invalidation. **Those vectors are not used to rank the lab's search results**, and neither component is a neural semantic-search model.

The lab uses `LifecycleIndex.upsert()`, `LifecycleIndex.delete()`, `LifecycleIndex.publish()`, `LifecycleIndex.search()` and `LifecycleIndex.status()`. A synthetic `AccessContext` models tenant and roles; it is a test fixture, not user authentication.

The result report tracks nine milestones:

1. Initial index publication.
2. Source edit before reindexing.
3. Updated index publication and obsolete-chunk retirement.
4. Metadata-only update with feature reuse.
5. Tombstone application and removal from the active projection.
6. Injected failure before the active-pointer switch.
7. Successful retry with new permissions.
8. Synthetic encoder migration and repeat no-op.
9. Rejection of an older event that would resurrect a deleted document.

### 8.2 Demonstrate an update without stale retrieval

The original Atlas runbook has two paragraphs, including the instruction to restart the cache service. Version 2 replaces the content with a credential-rotation instruction and uses only one paragraph. The source ledger is updated *before* the index is rebuilt.

At that moment, the old snapshot still exists, but the query gate compares its `source_version` with the current source. The old runbook is excluded. After `publish()`, the new text is searchable and the previous second chunk no longer exists in the active generation.

From the lab's deterministic run:

| Milestone | Active chunks | Newly computed features | Reused features | Retired chunk IDs |
|---|---:|---:|---:|---:|
| Initial publish | 8 | 6 | 2 | 0 |
| Runbook edit | 7 | 1 | 6 | 1 |
| Metadata-only edit | 7 | 0 | 7 | 0 |
| Delete legacy handbook | 6 | 0 | 6 | 1 |
| Encoder migration | 6 | 6 | 0 | 0 |

The initial publication uses only six computations for eight chunks because identical text occurs in both tenants. The identities are nevertheless distinct. The metadata-only update causes a new source revision and a new publication, but no feature recomputation because the feature input text did not change.

Do not overinterpret those counts. They are neither neural embedding costs nor a speed benchmark. They demonstrate the invariants encoded in the fixture and the cache key.

### 8.3 Validate deletion and access changes under failure

After writing a version 2 tombstone for the `legacy-handbook`, the search path returns no legacy document *even before re-publication*. It also remains absent after publication. The test then revokes public access to the release guide. An injected failure interrupts publication before the generation pointer changes. The old pointer is preserved, but the release guide is still excluded from unauthorized queries by the live source-policy check.

When the failed publication is retried successfully, Atlas staff can retrieve the guide and Atlas operations cannot. This is a **read-time permission check in a synthetic one-process system**, not proof that a production multi-tenant deployment is secure.

### 8.4 Check deletion after restarting the process

The test suite creates a new `LifecycleIndex` pointing to the same directory after a deletion tombstone. The deleted content remains absent from search. This catches a frequent development mistake: a permission or deletion check exists only in memory and disappears after an application restart.

### 8.5 Read the important parts of the source code

The indexer retains an immutable generation file and switches `active.json` only after it finishes staging:

```python
content = {
    "schema": 1,
    "encoder": encoder,
    "source_digest": digest(ledger),
    "chunks": chunks,
}
generation = digest(content)
atomic_json(generations / f"{generation}.json", content)
# Validate that the source ledger has not changed during staging.
if digest(self._ledger()) != content["source_digest"]:
    raise LifecycleError("source ledger changed during snapshot construction")
atomic_json(self.pointer_path, {"generation": generation})
```

The real implementation includes reuse, failure injection and no-op detection. The read-side check blocks superseded chunks:

```python
source = ledger.get(chunk["source_key"])
if not source or source["deleted"]:
    continue
if source["tenant"] != context.tenant:
    continue
if chunk["source_version"] != source["version"]:
    continue
if chunk["content_hash"] != source["content_hash"]:
    continue
if "public" not in source["roles"] and not (context.roles & frozenset(source["roles"])):
    continue
```

This read gate makes the lab's old index snapshots **less available but safer against stale content**. It is not a substitute for real identity verification or source ACL enforcement. A secure deployment must ensure every API and retrieval path uses verified scope and enforces the current policy.

---


> **Pause & retrieve:** How can a stale published index be prevented from serving deleted content?

## 9. Observe freshness, convergence and deletion separately

> **Reading session 3/3 · ~15 min** — Observe freshness, convergence and deletion separately. Focus on the examples and confirm the stated limitation before continuing.

A production dashboard should not reduce index health to “the worker succeeded.” A worker can succeed while leaving an orphan chunk, updating only one retriever of a hybrid system or failing to propagate a permission change.

Build a measurable contract:

| Signal | What it detects | Candidate response |
|---|---|---|
| Source-to-index lag | Update delay and backlog | Alert on age of oldest pending revision |
| Version mismatch count | Stale retrieval attempts | Hold serving or trigger reindex |
| Tombstone propagation lag | Deleted documents still in old generations | Ensure immediate query gate and cleanup |
| Current-source eligibility failure | Access or revision mismatch | Block result and audit source event |
| Recomputed-feature count | Re-embedding workload | Identify unexpected cache invalidation |
| Orphan chunk count | Deleted or shrunk source still represented | Reconcile source-to-chunk manifest |
| Generation cutover failures | Unsafe publish attempt | Keep previous pointer; retry staging |
| Active generation integrity | Corrupt or missing index snapshot | Fail closed; restore validated generation |
| Evaluation drift | Retrieval quality change after updates | Re-run frozen queries and relevance checks |

An SLO might say: “95% of non-critical document edits become searchable within a specified window, while deletions and access revocations are excluded from results immediately on the authorized serving path.” The window must be negotiated for the product and measured under realistic load; the lab does not establish production latencies or availability levels.

### 9.1 Debug by reconciling concrete identities

For a complaint such as “a deleted policy still appears,” inspect these facts in order:

1. What was the stable source ID and tenant?
2. What source version and tombstone were actually committed?
3. Did the change detector capture that event?
4. Did the index reconcile all chunks of that source, including those whose IDs changed?
5. Which generation did the user query, and when did it become visible?
6. Did the query-time eligibility gate enforce the current version and access rules?
7. Did a separate cache, backup, retrieval proxy or secondary index return the old record?

Do not conclude “embedding problem” merely because the failure surfaced as a search result. A semantic retriever can retrieve a stale chunk with excellent similarity.

### 9.2 Integrate with earlier chapters

Re-run the retrieval evaluation set from M03 after an index migration. Changes to the corpus affect labels: an old judgment may refer to a source revision that is no longer valid. Track evaluation-fixture version alongside source snapshot version. When using hybrid retrieval, reconcile lexical and vector projections to the same declared corpus state. When using contextual enrichment, invalidate representations if the context prefix changes—even if the underlying paragraph remains byte-identical.

---

## 10. Engineering decisions: keep, replace or migrate

Consider these real-world operating choices.

**Case A: A five-hundred-document internal handbook updated weekly.** A scheduled complete rebuild may be more robust than a complex event-driven indexer, provided deletion and access changes are enforced at query time. Operational simplicity can be the right optimization.

**Case B: A large knowledge repository with frequent small changes.** Incremental extraction, change tracking and selective re-embedding usually reduce computation. Add periodic reconciliation, tombstone retention and tests for unexpected orphaned chunks. Do not infer that a vendor's upsert method solves all lifecycle semantics.

**Case C: A new embedding model is ready.** Use a separate generation or collection, evaluate the same query set, verify dimensional and encoder compatibility, switch traffic under a documented visibility mechanism, and retain a rollback plan that honors current source restrictions.

**Case D: A confidential source is deleted.** Enforce access immediately, stop serving cached copies, reconcile the active index, and follow an auditable erasure policy for historical storage. The deletion requirement is not satisfied merely because `search()` now returns an empty list.

**Case E: A hybrid index is updated while a worker crashes.** Verify that lexical and vector components share a coherent corpus revision. Either stage and switch them together or implement an explicit read-eligibility strategy that prevents contradictory, unauthorized or superseded evidence from reaching the answer generator.

### Decision matrix

| Constraint | Prefer | Verify |
|---|---|---|
| Small corpus, low update rate | Full rebuild | New generation contains all live sources |
| High update volume | Incremental writes | Correct ordering, no stale/deleted chunks |
| High confidentiality | Source-based read gate | Revocation blocks immediately across paths |
| Encoder migration | Blue/green generation | No incompatible vector-space mixing |
| Frequent metadata updates | Separate metadata from feature input | Changes propagate without unnecessary embeddings |
| Strict data erasure | Tombstone + cleanup workflow | Old generations, caches and backups handled |

There is no universal “always incremental” rule, just as there is no universal “BM25 must be rebuilt” rule. Choose based on the source, engine, consistency requirement and measured workload.

---

## 11. Knowledge check and applied exercises

**Exercise 1 — Identify the missing update.** A source document changes from four paragraphs to two. An incremental indexer upserts both new chunks but never deletes any existing chunk IDs. Draw the resulting active state and specify an algorithm that removes the two obsolete chunks without removing chunks belonging to another source.

**Exercise 2 — Replay and conflict.** Process an event for version 7, then an identical version 7 replay, then a conflicting version 7 event, and finally a delayed version 6 event. Which should apply, no-op, or fail? Explain how this changes if the upstream system offers timestamps but no trustworthy per-source ordering guarantee.

**Exercise 3 — Compare invalidation.** Explain whether a feature must be recomputed when: (a) a document title changes but it is not embedded; (b) an access role changes; (c) text changes; (d) the encoder changes; (e) the document title *is* prepended to every chunk before embedding. Your answer must identify the actual feature-input contract.

**Exercise 4 — Simulate a publication failure.** Run the lab, record the generation pointer, inject a failure before the switch, and show that the pointer does not move. Then show that a changed or access-revoked source is not returned through the old generation. Explain the availability trade-off.

**Exercise 5 — Deletion versus erasure.** Run the delete scenario and inspect the old files under `generations/`. Explain precisely why the absence of a search result does not prove data erasure. Propose an audited cleanup policy and describe which records should remain to prevent stale resurrection.

**Exercise 6 — Production architecture.** Design an indexing service for ten thousand technical documents with hourly updates. Include a change source, event ordering, source-scoped IDs, embedding invalidation, an active generation, query-time access checks, a deletion path, monitoring and a rollback procedure. State which properties are strongly consistent and which may be eventually consistent.

### Evaluation rubric (12 points)

| Criterion | 0 points | 1 point | 2 points |
|---|---|---|---|
| Source identity and versioning | Unclear | Partial contract | Stable IDs and version conflict behavior |
| Update/delete reconciliation | Old chunks survive | Partial cleanup | Demonstrates no stale active results |
| Representation invalidation | Recompute-all or never | Partial differentiation | Distinguishes text, metadata and encoder changes |
| Publication and failure recovery | No coherent cutover | Basic retry | Validated staged generation and safe retry |
| Authorization and erasure | Conflates retrieval and erasure | Recognizes one boundary | Separate current ACL gate and historical cleanup |
| Evidence and decision quality | Unsupported claims | One metric | Reproducible outputs, limits and trade-off decision |

**Suggested pass:** 9/12 with no zero for update/delete reconciliation or authorization and erasure. Passing tests is necessary but not sufficient; the student must explain the real production gaps.

---

## 12. Summary and further reading

The lifecycle of a RAG index starts with an authoritative source and ends with a **verified serving state**, not merely a successful insertion. Reliable systems need stable source IDs, version ordering, idempotent replay, explicit deletions, feature-input-aware invalidation, coherent publication and current permission enforcement. Incremental reconciliation and full rebuilds are complementary engineering options. An index can be available, relevant and still obsolete.

The lab demonstrates these contracts with synthetic records, immutable local generations and 16-dimensional hashed lexical features. It does **not** provide real embeddings, distributed transactions, a vector database, IAM, permanent data erasure or statistically generalizable performance results. Use its test suite as a starting contract, not a production certification.

**Connection to the next module:** Advanced retrieval improves candidate selection; it does not ensure that the candidates are current or authorized. The next Production RAG module addresses the operational reliability of the full service—failure handling, monitoring, cost controls and deployment decisions.

### Primary technical references (verified on 2026-11-24)

1. **Qdrant — Points and upsert API:** `https://qdrant.tech/documentation/manage-data/points/` and `https://api.qdrant.tech/api-reference/points/upsert-points`. Demonstrates documented point identity, overwrite and write behavior.
2. **Apache Lucene — IndexWriter API:** `https://lucene.apache.org/core/9_12_1/core/org/apache/lucene/index/IndexWriter.html`. Establishes that lexical search infrastructure can update and delete documents; BM25 itself is not an update interface.
3. **Elasticsearch — Update a document:** `https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-update`. Explains source update semantics and internal reindexing.
4. **Microsoft — Run or reset indexers:** `https://learn.microsoft.com/en-us/azure/search/search-howto-run-reset-indexers`. Covers incremental indexing, high-water marks and reset limitations.
5. **Microsoft — Change and delete detection:** `https://learn.microsoft.com/en-ca/azure/search/search-how-to-index-azure-blob-changed-deleted`. Covers source-specific deletion detection and soft deletion.
6. **Qdrant — Collections and aliases:** `https://qdrant.tech/documentation/manage-data/collections/`. Documents atomic alias changes for switching index collections.
7. **Qdrant — Switching embedding models:** `https://qdrant.tech/documentation/faq/qdrant-fundamentals/`. Recommends building a new collection and changing its alias for model migrations.
8. **Microsoft — Index projections:** `https://learn.microsoft.com/en-us/azure/search/search-how-to-define-index-projections`. Documents indexing of source changes and source-to-chunk relationships.

**Course source:** Supplied `Production-RAG.txt`, **[2:10:35–2:13:20]**, for the in-memory BM25 rebuild behavior. The lifecycle, synchronization, failure-injection and authorization demonstrations are original editorial extensions and are not claims of coverage by the supplied transcript.

### Key terms

**Upsert:** create or replace a record by stable identity, subject to backend/version semantics. **Tombstone:** explicit record that a source was deleted. **Freshness gate:** check that a hit is still eligible under current source state. **Idempotency:** processing the same event twice has the same intended effect as once. **Generation:** coherent immutable index snapshot. **Cutover:** changing which generation serves queries. **Representation invalidation:** recomputing derived features when their inputs or computation contract change. **Reconciliation:** bringing a derived index back into agreement with its authoritative source.
