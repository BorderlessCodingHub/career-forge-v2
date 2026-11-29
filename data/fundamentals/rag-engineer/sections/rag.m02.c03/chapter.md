---
id: rag.m02.c03
guide: production-rag
module: rag.m02
title: Metadata Filtering and Retrieval Scope
subtitle: Select the right candidates without turning retrieval filters into access control
level: intermediate
kind: architecture
priority: core
estimated_read_minutes: 34
estimated_lab_minutes: 55
prerequisites:
- rag.m02.c02
learning_objectives:
- Design metadata that separates optional discovery filters from mandatory access restrictions.
- Compare pre-ranking and post-ranking filtering and demonstrate top-k starvation.
- Enforce tenant and role scope from a trusted identity, including permission changes.
- Test provenance and filtering behavior while recognizing index-specific limitations.
source_topics:
- RAG-07
source_coverage: supported
verification_status: transcript-checked-official-documentation-reviewed-stdlib-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m02.c03/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m02.c03.zip
source_original_sha256: 0342fe77c15268feafb1c79f4021131eeb14284bcd7e464ea0feb895063efaba
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m02.c03.md
---

# Metadata Filtering and Retrieval Scope

> **Engineering question:** If the user asks about databases, how do we return relevant database documents **without accidentally exposing another team's or customer's information**?

At this point in the Orion documentation assistant, you already know how to ingest documents, identify their sources, store synthetic vectors, and rank candidate passages by cosine similarity. The next problem is not a new embedding model. It is **what is allowed to participate in the ranking**.

Imagine this search request:

> "Which database systems are supported?"

A naïve retriever scores every chunk and returns its first two matches. Its top-ranked chunks describe architecture and alerting—not database services. The database reference exists, but falls below the cutoff. Adding `topic = database` **before** selecting the nearest results changes the candidate set and lets the database reference surface.

Now introduce another customer, Atlas, into the same index. An Atlas database document has a nearly identical vector to the query. If the Orion user's request can rank or return Atlas records, the application has a **data-boundary defect**, not a ranking improvement opportunity. A developer cannot fix that defect by asking an LLM not to reveal secrets. The access decision must be enforced by the application and storage boundary, before protected content reaches generation.

This chapter covers two distinct controls:

1. **Retrieval scope:** narrow candidates by topic, language, document lifecycle, date, or other metadata relevant to the information need.
2. **Authorization scope:** determine, from a *trusted identity and current policy*, which documents the caller may access at all.

Both may be represented by metadata in an index. They are **not the same responsibility**.

The required laboratory performs real deterministic filtering, authorization checks, exact cosine scoring, rankings, access revocation checks, and provenance preservation using the Python standard library. It uses a hand-authored eight-document corpus and synthetic three-dimensional vectors—not neural embeddings, an ANN database, live authentication, or a deployed authorization service. These constraints keep the effects inspectable and the lab free to run.

---

## 1. What you will build

By the end, you should be able to:

- Design metadata that separates optional discovery filters from mandatory access restrictions.
- Compare pre-ranking and post-ranking filtering and demonstrate top-k starvation.
- Enforce tenant and role scope from a trusted identity, including permission changes.
- Test provenance and filtering behavior while recognizing index-specific limitations.

**Prerequisite:** `rag.m02.c02 — Semantic Search and Score Interpretation`. You should understand exact cosine top-k search, why rankings need explicit score semantics, and why a high score is not evidence of answer correctness.

**Assessment:** submit the lab output, green tests, one before/after ranking explanation, and a short architecture note describing your authorization boundary. The closing exercises add negative tests and a backend migration plan.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Metadata is part of the retrieval contract → Mechanics: where filtering changes ranking | ~15 min |
| 2 | Authorization is a security boundary, not a search preference → Backend mechanics: not all filters run the same way | ~15 min |
| 3 | Production design checklist → Source provenance and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Metadata is part of the retrieval contract

> **Reading session 1/3 · ~15 min** — Metadata is part of the retrieval contract. Focus on the examples and confirm the stated limitation before continuing.

### 2.1 Content and metadata answer different questions

A document's text tells us *what the source says*. Its metadata can tell us *where it came from, what kind of source it is, which policy applies, and when it was last published*.

A candidate record might look like this:

```json
{
  "id": "orion-db-reference",
  "source_id": "orion://database/reference",
  "tenant_id": "orion",
  "topic": "database",
  "language": "en",
  "status": "active",
  "published_on": "2026-03-20",
  "tags": ["supported", "database"],
  "visibility": "tenant",
  "encoder_version": "fixture-3d-v1",
  "vector": [0.8, 0.6, 0.0]
}
```

The `vector` in this example is a **teaching fixture**, not an embedding inferred from the text. The record's `source_id` lets the application trace the result to a specific source; the `id` is the index record identity. A production record may additionally need source revision, chunk offset, indexing timestamp, embedding-model hash, policy version, ownership and deletion/retention metadata.

| Field | Typical use | Who controls it? |
|---|---|---|
| `id`, `source_id` | Identity, citations, debugging | Trusted ingestion/indexing service |
| `topic`, `language`, `tags` | Discovery and relevance scoping | Validated ingestion; query may select supported filter values |
| `status`, `published_on` | Lifecycle and time range | Authoritative content pipeline |
| `tenant_id` | Tenant boundary | Trusted identity/policy and ingestion, **not caller override** |
| `visibility`, `allowed_roles`, `allowed_users` | Access decision | Policy owner / authorization layer |
| `encoder_version` | Representation compatibility | Indexing contract |

A `topic` value does not prove that a chunk is relevant. A language filter does not translate documents. A publication date does not prove freshness. And a string field named `tenant_id` does not, by itself, enforce tenant isolation. These fields become meaningful only when the system validates their origin, type, and use.

### 2.2 Source identity, chunk inheritance, and updates

Suppose `database-handbook.md` is split into 20 chunks. The resulting records should inherit the source document's authorization attributes: tenant, visibility, group restrictions, and any applicable retention state. A derived chunk must not silently become public because the chunker copied only the text and forgot the ACL.

When the source's permissions change, affected chunks and any cached contexts must be updated or invalidated. If the source is deleted, leaving its old embedding and text searchable can be a data-retention failure. **Indexing permissions once does not eliminate the need to check them at retrieval.** These controls are specifically called out by OWASP's RAG Security Cheat Sheet.

### 2.3 Typed values and missing-field semantics

Filters need a precise contract. In our lab:

- `topic` and `language` are exact string equality tests; `Database` and `database` do not match automatically.
- `tags_any=("supported", "localized")` means **at least one** tag matches, not all.
- `published_on_or_after` is an inclusive ISO calendar date comparison; it is not a timestamp with time-zone semantics.
- `status` defaults to `active`. Archived records are not part of routine retrieval.
- A missing or unknown field is rejected by the input parser, rather than treated as a permissive wildcard.

Real databases may offer range, list, nested-object, geospatial, text or null operators. Their exact meaning must be confirmed in the selected backend. For example, Qdrant documents compound filter clauses such as `must`, `should`, and `must_not` as well as special handling for nested arrays. Do not silently project those semantics onto another API.

## 3. Mechanics: where filtering changes ranking

### 3.1 First, define the sets

Let:

- \(D\) be all indexed documents.
- \(A(u)\) be the documents the trusted principal \(u\) is currently permitted to read.
- \(F(q)\) be those satisfying the declared retrieval metadata conditions for query \(q\).
- \(s(q,d)\) be a similarity score, where a larger score is better.

The **eligible candidate set** for an exact search is:

\[
C(u,q) = D \cap A(u) \cap F(q).
\]

Then choose the best \(k\) documents **from that set**:

\[
R_k(u,q) = \operatorname{TopK}_{d \in C(u,q)} s(q,d).
\]

Notice that \(A(u)\) is not an optional filter. It is the access boundary. The caller can request a narrower `topic`, but cannot legitimately widen \(A(u)\) by adding `tenant_id=another_customer`.

For a pedagogical contrast, consider **late metadata filtering** of an already authorized top-k list:

\[
L_k(u,q) = \left(\operatorname{TopK}_{d \in D \cap A(u)} s(q,d)\right) \cap F(q).
\]

This can produce fewer than \(k\) matches even when enough matching documents exist elsewhere in the authorized corpus. In general, \(L_k\) and \(R_k\) are **not equal**.

That distinction is about **what a query intends to retrieve**, not a universal statement about the physical query plan of every vector database. An ANN engine might use filter-aware graph traversal, a filtered index, an oversampled candidate pool, or index-then-filter behavior depending on configuration.

### 3.2 Diagram: identity is not part of the prompt

```text
AUTHENTICATED REQUEST
        |
        v
  trusted app identity --------> authorization/policy data
  (user, tenant, roles)                 |
        |                               |
        +---------------+---------------+
                        |
                        v
             mandatory allowed scope
                        |
CALLER INPUT             |
query + allowed     -----+
metadata filters          |
                        v
                 eligible candidates
                        |
                        v
                 cosine ranking / top-k
                        |
                        v
                recheck access + source
                        |
                        v
             evidence passed to a generator
```

A user's natural-language request does not become an authentication token. A `tenant_id` in an HTTP body does not prove membership in that tenant. The server should derive the principal and allowed scope from independently verified credentials and current policy, then pass the effective restrictions to storage.

### 3.3 A worked top-k example

Our synthetic query vector is \([1,0,0]\). Its semantics are **manually assigned**; the lab does not assert that an embedding model generated it from the question.

For an Orion user with no privileged role, some authorized active candidates are:

| Candidate | Topic | Cosine score (approx.) | Eligible for `topic=database`? |
|---|---|---:|---|
| Architecture overview | architecture | 1.0000 | No |
| Alert routing | operations | 0.9949 | No |
| Database reference | database | 0.8000 | Yes |
| Portuguese database guide | database | 0.7071 | Yes |

The exact arithmetic is straightforward: the query is a unit vector and the database reference vector \([0.8,0.6,0]\) also has norm 1, so its cosine score is \(0.8\).

With **no topic filter and k=2**, the two results are the architecture overview and alert routing. Apply `topic=database` **to those two results afterward**, and no documents remain.

With **topic filtering before selecting top-k**, the database reference and localized guide become the first two. Both were in the same authorized corpus all along; the filter changed which records could occupy the limited result slots.

This is the chapter's core experiment: filters can improve *candidate suitability*, but cannot guarantee *answer correctness*. The relevant answer must still be checked against the retrieved text.

### 3.4 Filtering changes the denominator of evaluation

Suppose the query has a relevant document at rank 8 globally and rank 1 inside the filtered set. Recall@2 under the filtered configuration may improve, but only if the filter itself does not exclude relevant documents. A mistaken `language=en` filter can eliminate the only Portuguese source. A `published_on_or_after` rule can omit a still-valid older policy. Too-specific filters turn a potentially useful search into an empty result.

Distinguish three counts:

1. **Authorized candidates** — documents permitted by current policy.
2. **Metadata-scoped candidates** — authorized documents that match the requested facets.
3. **Returned hits** — the top-k from the scoped set.

These counts help debug selectivity, but can themselves become an information-disclosure channel. The lab exposes them only through an internal educational result structure; do **not** serialize tenant-sensitive counts into a public API by default.


> **Pause & retrieve:** Why can filtering after top-k return fewer usable results?

## 4. Authorization is a security boundary, not a search preference

> **Reading session 2/3 · ~15 min** — Authorization is a security boundary, not a search preference. Focus on the examples and confirm the stated limitation before continuing.

### 4.1 Four examples, four outcomes

Consider records belonging to two tenants, `orion` and `atlas`. Orion also has private content and documents intended only for the platform team.

| Trusted principal | Visible database subset in the fixture |
|---|---|
| `sam`, tenant `orion`, no privileged roles | Orion tenant-visible database documents |
| `pat`, tenant `orion`, role `platform` | Same subset, plus Orion platform-only runbook |
| `erin`, tenant `orion`, document owner | Same subset, plus Erin's private draft |
| User from `atlas` | Atlas content, not Orion content |

The lab models three visibility modes: `tenant`, `role`, and `private`. These rules are **illustrative**. Production identity and access management may use ownership, group membership, contextual policies, legal obligations, document sharing rules, and time-sensitive grants. A production server must verify the identity behind the principal; simply constructing the `TrustedPrincipal` object from client-supplied JSON would defeat the intended boundary.

### 4.2 Filter injection through ordinary application fields

A tempting design is to forward a client-provided filter directly to the vector database:

```python
# Do not treat this as authorization:
client_filters = request.json["filters"]
results = vector_store.search(query, filters=client_filters)
```

If the request controls `tenant_id`, `roles`, or `allowed_users`, it can attempt to cross the wrong boundary. The lab accepts an **allowlist of discovery fields** instead:

```python
from scope_retrieval import parse_user_filter

filters = parse_user_filter({
    "topic": "database",
    "language": "en",
})

# Raises ContractError, rather than using caller-supplied tenant scope:
parse_user_filter({"tenant_id": "atlas"})
```

The trusted server identity supplies tenant and permissions separately. Filtering by tenant is useful, but the **provenance of the value** is what matters.

### 4.3 Re-check before composing the LLM context

There can be a gap between choosing a result and reading its source text. Access might be revoked during that gap, a document might be deleted, or the published source might be replaced. The lab's `context_from_hits(...)` rereads the current document and verifies tenant and visibility again. If the record is unavailable, archived, or no longer authorized, it raises `AccessDenied` and requires fresh retrieval.

This is a small, deterministic example of avoiding stale authorization. It does not replace an atomic, policy-aware production query or a robust permission-versioning scheme. In production, account for authorization changes, cached passages, request concurrency, audit trails, source revocation and external storage consistency.

**Never rely on the language model to decide which restricted document it should ignore.** The context window is too late to establish the information boundary.

## 5. Building the standard-library lab

### 5.1 Run it

Extract `career-forge-rag-m02-c03-lab.zip`, open a terminal in the extracted lab directory, and run:

```bash
python run_lab.py --json
python -m unittest discover -s tests -v
```

Required runtime: **Python 3.10+**, standard library only. No database server, OpenAI key, GPU, SDK or network request is needed. The runnable project contains:

```text
career-forge-rag-m02-c03-lab/
  README.md
  run_lab.py
  fixtures/corpus.json
  scope_retrieval/__init__.py
  scope_retrieval/core.py
  tests/test_scope_retrieval.py
```

The executable fixture has eight records, across two tenants, with dates, lifecycle state, roles, source IDs and hand-authored three-dimensional vectors. It can be studied without a debugger and without depending on a vendor SDK version.

### 5.2 The core operation

The implemented retrieval flow is intentionally explicit:

```python
allowed = [doc for doc in documents if authorized(doc, principal)]
scoped = [doc for doc in allowed if matches(doc, conditions)]
scored = sorted(
    ((cosine(query, doc.vector), doc) for doc in scoped),
    key=lambda item: (-item[0], item[1].id),
)
result = scored[:k]
```

The source file contains additional validation: duplicate IDs, empty and nonfinite vectors, zero magnitude, dimension mismatches, encoder incompatibility, invalid status fields and malformed caller filters. The deterministic secondary sort by document ID keeps ties stable across runs.

`DocumentStore.search(...)` returns IDs, source IDs, ranks and scores. `DocumentStore.context_from_hits(...)` performs a fresh permission check and supplies the actual source passages.

**Important:** The lab stores records in Python memory; the JSON is a fixture loaded at startup. It does **not** implement a persistent index or a production authorization framework. Those topics were introduced separately in the preceding chapters and need a real backend integration before deployment.

### 5.3 Observed output

A successful run produces this selection behavior:

| Scenario | Returned document IDs |
|---|---|
| Orion guest, no topic filter, top 2 | `orion-architecture`, `orion-alerts` |
| Orion guest, database filter before top 2 | `orion-db-reference`, `orion-db-pt` |
| Orion guest, database filter after unfiltered top 2 | *(none)* |
| Orion platform user, database filter | `orion-db-team`, `orion-db-reference` |
| Orion private-document owner, database filter | `orion-db-private`, `orion-db-reference` |
| Orion guest, database + English + date since 2026-05-01 | *(none)* |

The last row is a useful reminder that adding filters can remove all evidence. It is not always an improvement.

No result returned for an Orion user includes `atlas-db`, even though Atlas has an extremely high-scoring fixture vector. The trusted tenant context excludes it from candidate selection. Tests also check that a retrieved team document cannot be assembled into context after its access policy has changed.

### 5.4 What the lab measures—and what it does not

Verified facts from the fixture:

- **75 unit tests passed** during local validation of access behavior, scoring contracts, filter semantics and denial cases.
- The before/after top-k experiment returns two versus zero documents on the configured example.
- The role and private examples return the expected IDs for their trusted fixture principals.
- Retrieved source content is denied if a document becomes unavailable or unauthorized before context assembly.

**Not demonstrated:** security of a real service against an adversary; identity verification from credentials; row-level database policy; correctness of a vendor SDK; ANN retrieval performance; neural embedding quality; tenant isolation under a shared HNSW structure; safe responses from an LLM. Those require separate deployment-level tests.

## 6. Backend mechanics: not all filters run the same way

### 6.1 Exact retrieval: the clean baseline

With an exact vector scan, the conceptual operation is straightforward: restrict eligible records, compute distances or similarities over them, and sort. In SQL-like terms:

```sql
-- Conceptual application query; parameters and access policy are
-- derived and enforced by trusted server/database layers.
SELECT id, source_id, content
FROM document_chunks
WHERE tenant_id = :trusted_tenant_id
  AND topic = :requested_topic
  AND status = 'active'
ORDER BY embedding <=> :query_vector
LIMIT :k;
```

The `<=>` operator is pgvector's **cosine distance** operator; lower is better. Unlike our Python lab, this uses a database query. It is **not** a complete security blueprint: a caller with unrestricted SQL access, an incorrect RLS policy, or a compromised service credential can bypass an application `WHERE` clause. Use least-privilege database access, tenant-aware isolation and independently tested authorization rules.

### 6.2 Approximate search can produce top-k starvation

Approximate nearest-neighbor indexes do not necessarily enumerate every eligible record before ranking. With pgvector's approximate indexes, the official documentation describes filtering after the index scan, sometimes returning fewer results than requested. It also documents **iterative index scans**, tuning controls, selective exact indexes, partial HNSW indexes, and table partitioning as approaches to filtered search.

Therefore, the pedagogical comparison **scope-before-top-k versus rank-then-filter** is a logical specification, not a claim that every ANN backend physically pre-filters. A backend query can include the filter and still lose eligible results due to ANN candidate limits. Test that behavior against a filtered **exact-search oracle** at realistic cardinalities.

### 6.3 Payload-aware ANN filters and indexes

Qdrant supports structured payload filters, dedicated payload field indexes, and filter-aware search. Its documentation describes indexes for matching and cardinality estimation; those indexes occupy resources and should be chosen based on frequently filtered fields. Its filterable HNSW behavior and query planner differ from pgvector's implementation.

For an API design, record the distinction between:

- **Logical contract:** no unauthorized records; obey filter semantics; return the best available eligible results to the extent supported by the configured search quality.
- **Backend mechanism:** filter-aware ANN traversal, scan-then-filter, filtered exact search, separate namespaces/collections, partitioned tables, or hybrid query planning.
- **Measured behavior:** observed eligible-hit count, exact-versus-ANN recall, latency, resource cost and failure cases.

You cannot determine actual ANN recall from our eight-record exact-search lab.

### 6.4 Decision table

| Approach | Useful when | Trade-off to validate |
|---|---|---|
| Shared index + enforced tenant predicate | Simple moderate-scale application with reliable policy enforcement | Cross-tenant boundary testing; filtered-ANN recall; authorization bottlenecks |
| Separate namespace/collection | Tenants require clearer search isolation or distinct lifecycle | Resource overhead; operations across tenants; metadata consistency |
| SQL table partitioning / partial index | Filter values are highly selective or stable | More index objects, deployment complexity, query planner behavior |
| Exact filtered search | High selectivity, small eligible sets, correctness baseline | Latency grows with eligible-set size |
| Filter-aware ANN + payload indexes | Larger eligible sets, repeated filters, lower-latency search | Index memory, build cost, tuning, approximate recall |

Choose based on tenant and policy needs first; then measure retrieval quality and cost. A namespace or partition is not a substitute for enforcing who can access that namespace.


> **Pause & retrieve:** Who is allowed to establish the tenant restriction for a query?

## 7. Production design checklist

> **Reading session 3/3 · ~15 min** — Production design checklist. Focus on the examples and confirm the stated limitation before continuing.

### 7.1 Security and correctness

- **Trusted principal:** derive identity, tenant and roles from validated server-side authentication; do not accept them as query facets.
- **Policy propagation:** attach policy metadata to every derived chunk and keep it synchronized with source permissions.
- **Allowlisted filters:** distinguish caller-controlled discovery fields from immutable access scope.
- **Context gate:** verify access again before building the prompt; use a policy-aware read if available.
- **Missing fields:** specify whether they fail closed, match nothing, or require reingestion. Defaulting to unrestricted access is not acceptable.
- **Lifecycle:** handle archived, deleted, revoked and expired sources in indexes and caches, including eventual consistency windows.
- **Least privilege:** ensure application and database identities cannot read unrelated tenants' records even if a filter is omitted.
- **Prompt boundary:** retrieved text remains untrusted data; permission checks cannot be delegated to generation prompts.

### 7.2 Retrieval quality and observability

- Log a policy/tenant scope identifier and safe aggregate retrieval diagnostics; avoid leaking other tenants' counts, raw query secrets or document contents into general-purpose logs.
- Record filtered candidate counts **internally**, top-k returned, zero-result rate, filter selectivity, retrieval latency, encoder and index versions.
- Evaluate **filtered** and **unfiltered** runs on labeled queries within the same authorization scope. Never compare results across users with different permissions as if those were identical retrieval experiments.
- Maintain tests for unsupported filter values, multilingual queries, archived sources, ambiguous tags, and false exclusion of relevant material.
- Validate real backend behavior with a filtered exact-search comparator before trusting ANN latency/recall claims.
- Use explicit fallback behavior when the filter produces zero hits. Do not widen security scope to fill a context window.

### 7.3 Common failures

| Symptom | Likely cause | Investigate |
|---|---|---|
| Zero results with documents known to exist | Filter too strict, language/status mismatch | Exact filtered count; date boundaries; normalized values |
| A user sees another department's content | ACL was lost during chunking, role inference error | Trusted identity, stored ACL fields, fresh policy check |
| One tenant retrieves another tenant's record | Client controls tenant filter, shared-index boundary missing | Auth middleware, database policy, namespace routing |
| Only 1 result for `k=10` | Few eligible records or ANN filtered-candidate limits | Filter selectivity and backend scan parameters |
| Source cited but currently unavailable | Deleted/archived content, stale cache or index | Source revision and cache invalidation path |
| Retrieval seems great in staging but fails in production | Different policy distribution and index size | Authorization-aware evaluation, tenant cardinality, ANN recall |

### 7.4 Costs and trade-offs

Metadata filtering can reduce the number of candidates that need expensive scoring or reranking, but it may also add index storage, query planning overhead, and complex policy synchronization. Multi-tenant isolation can increase operational cost while reducing cross-tenant risk and mitigating ANN interference. Adding indexes to *every* metadata field is rarely the right default. Choose fields with real filtering traffic and measure memory, latency and write overhead.

## 8. Exercises and knowledge checks

### Exercise 1 — Explain the top-k difference (Core)

In the fixture, the unfiltered first two results are architecture and alerts. Show why post-filtering those two by `topic=database` returns none, while filtering the eligible set first returns two database documents.

**Evidence:** Explain the order of operations using sets or a four-row ranking table. Identify the exact point where the database documents were discarded.

### Exercise 2 — Scope ownership (Core)

A request body contains:

```json
{
  "query": "database recovery",
  "filters": {
    "topic": "database",
    "tenant_id": "atlas",
    "roles": ["platform"]
  }
}
```

The authenticated server principal belongs to Orion and has no privileged roles. Which fields can the user legitimately select? Which must come from trusted policy? Describe the expected failure for unsupported filter fields.

**Evidence:** An allowlist and a description of how the real service verifies the identity and enforces tenant access. Do not use the language model as the authorization checker.

### Exercise 3 — Permission-change regression (Core)

Extend the fixture with a document that was accessible to the platform team, then becomes owner-only between retrieval and context construction.

**Evidence:** An automated test demonstrating that the context gate denies access after the change. Include an explanation of what the in-memory example does *not* prove about a distributed system.

### Exercise 4 — Selectivity, language, and lifecycle (Recommended)

Evaluate the combination `topic=database`, `language=en`, and `published_on_or_after=2026-05-01`. Why are there no results for the ordinary Orion user? Is the behavior always a retrieval failure? Propose a safe, testable fallback strategy that does not widen the authorization boundary.

**Evidence:** Compare the filtered and less-restrictive result lists, then state the decision criteria for relaxing an *optional* discovery filter.

### Exercise 5 — ANN migration review (Extension)

Choose either pgvector or Qdrant and write a one-page plan to test an ANN-backed, metadata-filtered implementation against the exact lab's logical contract.

**Evidence:** Schema, filters, appropriate isolation boundary, exact-search baseline, k/recall measurements, index/version controls, and cross-tenant negative cases. Any SDK code added for this exercise needs a separately pinned, reproducible integration test; it is not part of this chapter's validated results.

## 9. Assessment rubric

| Criterion | Weight | Passing evidence |
|---|---:|---|
| Filters and contracts | 20 | Correct typed fields, allowlisted input, explicit missing-value behavior |
| Retrieval ordering | 25 | Reproducible before/after top-k comparison and reasoned interpretation |
| Authorization separation | 25 | No caller-derived tenant scope; denial tests and current-policy recheck |
| Provenance and lifecycle | 15 | Source IDs retained; deleted/archived/revoked content addressed |
| Production judgment | 15 | Vendor differences, ANN quality, privacy and operational limits explained |
| **Total** | **100** | **Suggested passing threshold: 75, with authorization criterion not failed** |

The score is a **learning assessment proposal**, not a certified security review. Never use a passing unit-test suite as proof of production data isolation.

## 10. Summary and next step

- Metadata helps define **which records are good candidates** for a query.
- Access policy defines **which records a principal is allowed to see**. Both can constrain search, but only the second is a mandatory security boundary.
- Applying a topic filter before top-k can surface useful documents that a rank-then-filter flow drops. Overly strict filters can also hide evidence.
- Filter behavior is backend-dependent, especially with approximate indexes. Evaluate it with a trustworthy exact baseline.
- Source and access metadata must survive chunking, indexing, policy updates and context assembly; do not trust the LLM to enforce permissions.
- The Python laboratory demonstrates these contracts on a small synthetic corpus. It is an educational reference, not a production authorization system.

**Next chapter:** `rag.m02.c04 — Lexical Retrieval and BM25`. This will introduce term-based retrieval and show when exact words, identifiers and domain terms outperform a vector-only ranking, preparing the later module on hybrid retrieval.

## 11. Source provenance and further reading

**User-provided course transcript (S3):** `Production-RAG.txt`, approximately **1:21:34–1:24:22** (around line 618), shows a similarity search with a `topic = database` metadata filter and contrasts the results with an unfiltered search. The original demonstration supports the core idea that filters narrow candidates. **It does not establish authorization, real tenant isolation, or cross-backend ANN semantics**; those are additional engineering topics validated against separate sources and the chapter's teaching lab.

**Primary vendor and security references (S1, consulted 2026-11-24):**

1. **Qdrant — Filtering:** https://qdrant.tech/documentation/search/filtering/ — supported filter operators and predicate semantics.
2. **Qdrant — Indexing:** https://qdrant.tech/documentation/manage-data/indexing/ — payload indexes, cardinality estimation and resource trade-offs.
3. **pgvector — README, Filtering and Multitenancy:** https://github.com/pgvector/pgvector — filtered exact search, HNSW/IVFFlat filters, iterative scans and partitioning.
4. **OWASP — RAG Security Cheat Sheet:** https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html — chunk-level ACL inheritance, access checks, tenant isolation and fail-closed retrieval.
5. **OWASP — Vector and Embedding Weaknesses:** https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/ — background on vector-store security risks (2025 taxonomy; category numbering may differ in later editions).

**Original educational artifacts (S4):** the eight-record synthetic fixture, the exact cosine retriever, filters, toy access policy, before/after demo, exercises, and unit tests in `career-forge-rag-m02-c03-lab/` were built for this chapter. Their measurements must not be cited as external benchmark findings.
