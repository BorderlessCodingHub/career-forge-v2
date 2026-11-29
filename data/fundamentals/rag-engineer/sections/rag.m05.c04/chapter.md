---
id: rag.m05.c04
guide: production-rag
module: rag.m05
title: Authorization-Aware Retrieval and Tenant Isolation
subtitle: Make data eligibility an enforced retrieval contract, not a prompt suggestion
level: advanced
kind: architecture
priority: core
estimated_read_minutes: 65
estimated_lab_minutes: 110
prerequisites:
- rag.m02.c03
- rag.m05.c03
recommended_background:
- rag.m04.c05
- rag.m05.c01
- rag.m05.c02
learning_objectives:
- Distinguish authentication, authorization, retrieval scope, and relevance.
- Design trusted multi-tenant and per-document/chunk access decisions before ranking.
- Test direct access, revocation, caches, context assembly, and version changes.
- Defend an isolation architecture and identify the validations needed before deployment.
source_topics:
- RAG-20
source_coverage: gap-in-supplied-transcript; externally-researched
verification_status: official-security-references-reviewed; offline-contract-tests-performed
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m05.c04/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m05.c04.zip
source_original_sha256: b913c5294240917fc51ea651d0ca9509c74cac2669f316e44410899895e0c6e0
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m05.c04.md
---

# Authorization-Aware Retrieval and Tenant Isolation

> **Engineering question:** Two organizations upload their internal runbooks to the same retrieval system. One employee asks a question using wording almost identical to a confidential document owned by the other organization. Can the RAG system safely retrieve every semantically matching chunk and simply tell the LLM not to reveal restricted information?

**No.** Relevance is not permission. If the system places an unauthorized chunk into an LLM prompt, it has already crossed an access boundary. The model is not a reliable reference monitor; a safety instruction in the prompt does not repair the disclosure. The application must decide **which documents are eligible before selecting and assembling evidence**, and it must verify that decision again if permissions can change during processing.

This chapter joins concepts from *Metadata Filtering and Retrieval Scope* (`rag.m02.c03`) and *Prompt Injection and Untrusted Retrieved Content* (`rag.m05.c03`). Filtering determines which records qualify for a query; authorization determines which records the caller is allowed to observe. A retrieved document may be useful evidence, but it never grants additional permission or overrides server-owned policy.

You will implement a deliberately small retrieval service. It uses **real SQLite persistence and authorization checks**, a **lexical overlap scorer**, six synthetic identities, and ten synthetic documents spread across two tenants. It does **not** use a vector database, authenticate a live user, call an LLM, or prove the isolation characteristics of a managed search service. That distinction matters: tests of the contract are useful evidence, but not a production security certification.

## 1. Learning objectives and assessment evidence

By the end of the chapter, you should be able to:

1. Distinguish authentication, authorization, retrieval scope, and relevance.
2. Design trusted multi-tenant and per-document/chunk access decisions before ranking.
3. Test direct access, revocation, caches, context assembly, and version changes.
4. Defend an isolation architecture and identify the validations needed before deployment.

**Required evidence:** a policy decision table, a diagram of where checks occur, an executed access-control test matrix, a metadata-only audit report, and a short engineering decision record describing the remaining production risks.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | The first mental model: three decisions, not one → The lab architecture: deliberately small, enforceable contracts | ~17 min |
| 2 | Authorization models: tenant-wide, group, user, classification → Tenant and policy drift during ingestion | ~15 min |
| 3 | Reproducible lab experiment → Next chapter | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. The first mental model: three decisions, not one

> **Reading session 1/3 · ~17 min** — The first mental model: three decisions, not one. Focus on the examples and confirm the stated limitation before continuing.

A retrieval service must answer three questions in the right order:

1. **Identity:** who is making the request? The application obtains a validated identity from a trusted identity system or authenticated gateway. The identity is not derived from the model's answer or from a user-controlled `tenant_id` field.
2. **Eligibility:** which sources may this principal read *now*? Authorization depends on the tenant, user, groups, document status, classification, and potentially the intended task. Eligibility is policy; it is independent of semantic similarity.
3. **Relevance:** among eligible sources, which evidence is most useful for answering this particular question? A lexical or vector retriever may choose a ranking, but cannot expand the eligible set.

A simple expression for one document is:

\[
\operatorname{eligible}(u,d,t) = \operatorname{active}(u) \land
\operatorname{tenant}(u)=\operatorname{tenant}(d) \land
\operatorname{active}(d) \land
\operatorname{ACLAllows}(u,d,t) \land
\operatorname{classificationAllows}(u,d)
\]

The timestamp \(t\) is important: permissions and memberships change. A document that was readable during indexing may be prohibited by the time an answer is generated.

An example policy might say that anyone in **ACME** may read its handbook, but only the **SRE** group may read the ACME incident runbook. A separate **Globex** user may have the same SRE group name and even the same document ID as an ACME document; neither fact authorizes Globex to access ACME's runbook.

*Authentication* answers who a principal is. *Authorization* answers whether a particular principal may perform a particular operation on a particular resource. *Metadata filtering* narrows a relevant subset (for example, `topic=operations`). *Retrieval ranking* orders those eligible candidates. They are separate responsibilities, though production infrastructure may combine their execution for performance.

## 3. A concrete threat model

Assume one application serves multiple customers. Every customer uploads private troubleshooting documents. Ingestion turns documents into chunks and indexes their text for retrieval. At query time the system chooses chunks and passes them to an LLM.

**Assets:** source documents, generated chunks, embeddings or lexical index entries, citations, cached responses, group membership data, request traces, and summaries previously generated from source material.

**Trust boundaries:**

- The client may choose a question, `top_k`, or a non-security topic filter. It cannot choose its authenticated tenant, memberships, or allowed document IDs.
- The identity provider or identity adapter establishes the principal's identity. In a deployed system, tokens, issuer, audience, signature, expiration, and account state must be validated by supported infrastructure.
- An administrator-controlled authorization store or a trusted source connector supplies ACLs and classification labels. End-user-uploaded document text cannot set an unrestricted ACL.
- The search engine may score candidates, but its output is only a list of **potential** sources. The application must ensure those candidates are currently authorized.
- The context builder is a final disclosure boundary: once the LLM receives a chunk, the application cannot count on a prompt instruction to undo that disclosure.
- Cache and observability systems are additional copies or pathways for information; they need their own authorization and retention policies.

**Failure example:** the index stores an ACME payroll document and a Globex runbook in the same collection. A search for `payroll adjustment` scans all tenants, returns the highest-scoring documents, and only then applies a client-provided filter. A scoring change or missing filter can expose information outside the caller's tenant. The defect is architectural; changing the wording of a system prompt is not an adequate fix.

### Source coverage note

The supplied `Production-RAG.txt` transcript (around **4:34:32–4:46:30**) introduces input validation, pattern-based prompt-injection checks, sensitive-data masking, and output checks. Those are related security topics. **It does not substantively specify tenant-scoped retrieval, authoritative ACL inheritance, query-time authorization, or revocation semantics.** This chapter fills that recorded gap using separate primary technical security references, identified in the references section. It does not attribute this access-control model to the original transcript.

## 4. Where the authorization decision belongs

The intended pipeline looks like this:

```text
Authenticated request
  │
  ├─ Identity adapter → trusted principal + current group/role context
  │
  ▼
Application-owned eligibility policy
  │  tenant and ACL constraints, classification, document status
  ▼
Authorized candidate search (filter before top-k)
  │
  ├─ optional reranking of the authorized candidate set
  ▼
Current-permission recheck at context assembly
  │
  ├─ verify document revision, citation identity, source provenance
  ▼
LLM receives only authorized context
  │
  ▼
Citation and response checks → response to the caller
```

For a system that supports built-in document access control, prefer **storage- or search-enforced query-time authorization**. If using custom filters, derive them on the server from a trusted principal and verified ACL mappings. A separate final recheck is useful protection against changes occurring between retrieval and generation; it does not make an overbroad raw search safe if unauthorized results have already been exposed to an application component or logs.

A defensive design may employ more than one enforcement point: an ACL-aware connector during ingestion, an authoritative access-policy service, an index that performs permission filtering, server-side result validation, and a final context gate. These controls protect different failure modes; they are not interchangeable.

### Authorization is not a ranking feature

A common mistake is to ask an LLM, “Which results should this user be allowed to see?” An LLM can describe policy text, but it should not be granted the authority to decide access to restricted records. Its outputs are probabilistic and can be influenced by lower-trust content. Use code and trusted policy services for access decisions; use a model to answer questions from the allowed evidence.

## 5. Filter-before-top-k versus filter-after-top-k

Imagine the synthetic query **`rollback service`**. Within ACME there is an SRE runbook, and a billing-only troubleshooting note that uses those same terms. The billing note may score highly. Alice belongs to SRE but not Billing.

Consider the anti-pattern:

```python
# Anti-pattern: concept only; not the lab's retrieval implementation.
all_candidates = search_without_permissions(question, top_k=1)
visible = [doc for doc in all_candidates if is_authorized(alice, doc)]
```

If the top-ranked result is billing-only, the final result is empty even though an authorized SRE runbook exists just below it. Worse, unauthorized candidate bodies may already have reached other components, logging, or a reranker.

Now compare:

```python
principal = identity_adapter.resolve_validated_request(request)
policy_filter = authorization_service.for_principal(principal)
visible_candidates = search_with_mandatory_filter(
    question=request.question,
    authorization_filter=policy_filter,
    top_k=1,
)
```

The second design ranks **eligible records**, not every record in the system. It can surface the SRE runbook at top-1. For vector ANN systems, the exact mechanics and accuracy under restrictive filters vary by index and database; validate them with the selected technology. Do not assume the physical execution plan is identical across vendors.

**A second distinction:** `topic=operations` is a user-specified *relevance* filter. `tenant=acme AND permitted(principal,doc)` is a mandatory *authorization* constraint. It is acceptable for the former to be adjusted by the client. The latter must be generated and enforced by trusted server code.

## 6. Access metadata starts at the source

The ingestion pipeline must preserve more than title, text, and embedding. At minimum, every document needs a stable source identity and an authoritative access policy. A useful conceptual schema is:

| Field | Purpose | Who owns it? |
|---|---|---|
| `tenant_id` | Prevent data from different organizations being joined accidentally | Trusted ingestion configuration |
| `document_id` | Stable identity within the tenant | Source connector / registry |
| `source_revision` | Detect stale content | Source ingestion pipeline |
| `access_mode` | Tenant-wide or restricted | Authorized policy owner |
| `allowed_user_ids` | Explicit grants | Source ACL or policy service |
| `allowed_group_ids` | Group grants | Source ACL or policy service |
| `classification` | Additional sensitivity requirement | Authorized classifier / administrator |
| `active` / revocation state | Exclude retired or prohibited records | Policy and source lifecycle |
| `chunk_id` | Stable citation within a document revision | Chunking pipeline |

**Never infer permission from document relevance, a filename, or a sentence in the document body.** A heading such as “Internal use only” may provide a clue for classification review, but it does not grant an identity access. Likewise, an uploaded JSON fragment containing `allowed_groups=["everyone"]` is not an authoritative ACL unless a trusted policy process validated it.

Chunks must be linked to the source's current authorization state. One option is to store access metadata with each chunk; another is to join current document ACLs at query time. If you denormalize an ACL into an index, you also need a reliable, tested propagation mechanism for updates and revocations. An obsolete index entry with an old permission list is a data-leak risk.

### Uncertain ACLs should not become public

What if the connector cannot read a source's permission list? It is tempting to treat missing metadata as “tenant-wide” so the document remains searchable. That turns a connector failure into an authorization escalation. A safer default is to quarantine the document, mark the sync as incomplete, and require remediation rather than silently widen access.

The lab rejects restricted documents without a user or group grant. Real implementations may need richer policies, such as explicit denials, nested group membership, resource inheritance, time-bounded grants, and sensitivity labels. These rules should be defined and tested, not guessed from a field's presence.

## 7. The lab architecture: deliberately small, enforceable contracts

The required lab uses Python's standard library and SQLite. It stores identities, documents, chunks, and an authorization-change epoch in local tables. Its API is a Python module rather than a public HTTP service. That minimizes unrelated infrastructure, while making each boundary inspectable.

The synthetic fixture includes **six identities** distributed across **two tenants**, with roles represented by groups such as `sre` and `billing`, and **ten documents**. The same `doc_id` appears in both tenants to expose a common modeling mistake: document identity is not globally unique unless the schema guarantees it. Its real primary key is `(tenant_id, document_id)`; chunks add `chunk_id`.

For example, `acme/shared-id#step1` and `globex/shared-id#step1` are distinct records. A direct chunk lookup that only checks `document_id='shared-id'` could mix them. The lab's SQL joins and lookups always include the current principal's tenant.

### Query-time checks in executable code

The relevant portion of `rag_authz/core.py` is:

```python
# The principal is resolved by a trusted server adapter, not request JSON.
p = store.principal("alice")
hits = store.search(p, Request("rollback service", top_k=2))
context = store.context(p, hits)
```

Inside the implementation, the storage query includes a mandatory tenant predicate:

```sql
SELECT d.*, c.chunk_id, c.text, c.revision AS chunk_revision
FROM chunks AS c
JOIN documents AS d
  ON d.tenant = c.tenant AND d.doc_id = c.doc_id
WHERE d.tenant = :authenticated_tenant
  AND d.active = 1
  AND c.revision = d.revision;
```

**Important implementation boundary:** this SQL example alone is **not** a complete ACL filter; the local lab additionally checks each returned row against the current user/group policy *before ranking or returning results*. In a production system, prefer database/search-native enforcement or an equivalent server-side mechanism with verified query-time behavior. In this local SQLite demonstration the application process still reads candidate rows before checking ACLs; a multi-tenant deployed search system needs stronger isolation controls and a clear audit of which service components may see unauthorized rows.

The scorer uses simple lexical token overlap. It illustrates candidate selection; it is not BM25, an embedding model, vector similarity, or ANN. Authorization should be applied just as carefully regardless of which ranker follows it.

### No live authentication in the lab

The `principal("alice")` call retrieves a principal from a trusted **fixture identity registry**. It is **not** a login flow. Any Python caller with direct access to that API could choose a different fixture user. This is intentionally limited to a local lab. A real service must derive the principal from a validated server-side security context and must not accept arbitrary `user_id`, groups, or tenant from an unauthenticated caller.


> **Pause & retrieve:** Why must an access decision be rechecked after retrieval but before context assembly?

## 8. Authorization models: tenant-wide, group, user, classification

> **Reading session 2/3 · ~15 min** — Authorization models: tenant-wide, group, user, classification. Focus on the examples and confirm the stated limitation before continuing.

A practical access rule often combines multiple conditions. The lab uses a small model with:

- **Tenant-wide:** the document is visible to active users belonging to that tenant, but not to anonymous users or users from other tenants.
- **Restricted by group:** the user must currently belong to one of the document's permitted groups.
- **Restricted by user:** the user must appear in the document's user grants.
- **Classification:** the user's current clearance must meet the document's classification requirement in addition to the other conditions.
- **Active revision:** the document must not be revoked, and the chunk must match the current source revision.

For example, an ACME SRE employee may open a service runbook; an ACME billing employee may open its finance document; both may open the tenant-wide handbook; neither may open a Globex document solely because they share a group name.

Group names are scoped semantically by the tenant and the trusted identity registry. A string match on `"sre"` without tenant identity is insufficient. Real role hierarchies and attributes need a clearly specified policy model—RBAC and ABAC are not synonymous—and a defined default-deny behavior.

### A permission decision table

| Principal | Document | Expected decision | Reason |
|---|---|---|---|
| ACME Alice / SRE | ACME service runbook | Allow | Same tenant, matching group |
| ACME Bob / Billing | ACME service runbook | Deny | Group mismatch |
| ACME Bob / Billing | ACME invoice SOP | Allow | Matching group |
| ACME Carol / no special group | ACME handbook | Allow | Tenant-wide document |
| ACME Carol | ACME executive notes | Deny | No user grant or clearance |
| Globex Gina / SRE | Globex service runbook | Allow | Same tenant, matching group |
| Globex Gina / SRE | ACME invoice SOP | Deny | Cross-tenant |
| Disabled ACME Dave | Any document | Deny | Identity inactive |

A positive-only test suite would miss most of these faults. Negative tests are first-class requirements, especially for multi-tenant applications.

## 9. Direct-ID access must use the same policy

A secure search endpoint is not enough if another endpoint exposes `GET /documents/{id}` or `GET /chunks/{chunk_id}` without equivalent checks. Users may obtain IDs from old citations, bookmarks, logs, or guessed patterns. The application must not use possession of a source ID as proof of authority.

The lab's `fetch_chunk` method validates the current principal and queries by `(tenant, document, chunk)`. It returns the same generic `NotFound` exception for an inaccessible record and a nonexistent record. This avoids trivially confirming the existence of a restricted document through different error messages. It does not eliminate all possible timing or size side channels, which require broader operational controls.

Other paths should be reviewed with the same rigor: export, document previews, citations, search suggestions, count and facet endpoints, per-user history, feedback tooling, batch APIs, and asynchronous jobs. It is easy to secure the RAG answer path and overlook an auxiliary read endpoint.

## 10. Revocation and the time-of-check/time-of-use problem

Imagine an SRE employee retrieves a runbook at 10:00:00. At 10:00:01, an administrator removes the employee from SRE. At 10:00:02, the answering service assembles its prompt from the earlier retrieval results.

If the application relies on permission checks performed at 10:00:00, the revoked material may still enter the prompt. This is a time-of-check/time-of-use (TOCTOU) failure. Revocation can affect a source ACL, group membership, tenant membership, account state, classification, or document lifecycle.

The lab performs a second check at context assembly:

```python
old_hits = store.search(alice, Request("rollback service"))
store.set_policy("acme", "shared-id", allowed_groups=["billing"])
context = store.context(alice, old_hits)
# The previously available ACME runbook is now excluded.
```

This does not provide universal instantaneous revocation across an actual distributed deployment: replication delay, external group directory refresh, index propagation, cache invalidation, and model-provider request timing remain operational concerns. Set an explicit revocation service-level objective (SLO), identify the authoritative policy source, and test it end-to-end.

### Source updates and stale chunks

A content update can change what a citation means. The lab also checks `source_revision`, so a chunk retrieved from revision 1 is not automatically accepted as evidence after revision 2 has replaced it. The check is about **consistency and citation integrity**. It complements authorization; it is not itself an ACL.

Revoking retrieval is also distinct from data deletion. A row may be excluded from search but still remain in historical databases, backups, logs, exported files, or previously generated responses. Retention and deletion require their own workflows.

## 11. Cache design is an authorization decision

A general-purpose cache keyed only by query text is dangerous in a multi-user RAG application. Two users may ask the same question but be entitled to different documents. If the cache returns a prior user's answer, it could reveal information the current user cannot access.

Minimum requirements include:

- Scope entries by **authenticated tenant**, **principal or equivalent permission cohort**, and relevant query parameters.
- Invalidate or re-evaluate entries when document permissions, group membership, account status, classification, document revision, or source status change.
- Avoid caching sensitive generated answers as though they were reusable across all users in the same tenant; two users in the same tenant may have different grants.
- Perform final authorization checks when rehydrating document IDs and before returning contextual text.
- Treat a cache hit as a performance hint, not as a new authorization grant.

The lab's `ScopedCache` caches only candidate document/chunk IDs, includes a change epoch in its validity contract, and re-fetches authorized text on cache hits. This design is conservative and not optimized for distributed throughput. Production caches need coherent invalidation across processes, careful handling of group membership propagation, and a defined confidentiality model for stored entries.

### Avoid hidden leakage through observability

A trace that records every retrieved chunk may contain private documents. Even when the response is blocked, a raw retrieval trace might expose the candidate set to operators or downstream telemetry vendors. Prefer metadata-only audit records, restricted access to detailed diagnostic artifacts, explicit retention, and redaction or omission of sensitive content. The lab's `safe_audit` exports counts and pseudonymous identifiers, not raw queries or document bodies. Its truncated unsalted SHA-256 identifiers are pedagogical placeholders, **not** a privacy-preserving production pseudonymization design; use a keyed construction and appropriate governance where needed.

## 12. Isolation strategies in real vector and search backends

An authorization design has both **logical semantics** and **physical implementation**. They should be reviewed separately.

| Strategy | Benefits | Trade-offs / cautions |
|---|---|---|
| Shared collection + mandatory tenant/ACL filter | Lower operational overhead; simpler shared infrastructure | Requires airtight server-owned filters, consistent ACL metadata, and tested ANN behavior under filters |
| Tenant-specific namespace / partition | Limits accidental cross-tenant candidate mixing and can simplify operations | Namespaces do not authenticate users; access to another namespace remains possible if the application uses excessive credentials or a user-controlled namespace |
| Dedicated collection, shard, or database per tenant | Stronger operational boundaries and tenant-specific scaling | Higher provisioning, maintenance, migration, and cost overhead; still requires correct principal-to-tenant mapping |
| Database row-level security | Policy enforced near stored records, useful when relational sources participate in retrieval | Database roles, owners, privileged connections, bypass rules, and session context need careful configuration |

These choices are not necessarily mutually exclusive. A regulated application might use isolated tenant databases with RLS inside them, plus a separate policy service for document classification. A smaller product may use a shared collection and tenant filtering, backed by regression tests and conservative service credentials.

**Qdrant** documents payload-based multitenancy and tenant-oriented indexing and sharding arrangements. **Azure AI Search** documents document-level controls and custom security-filter patterns, with some features depending on data source and API version. **PostgreSQL** documents row-level security policies; an owner or privileged role may bypass policies depending on configuration. These capabilities are product-specific; review exact versions and deployment permissions rather than copying a conceptual SQL fragment as a complete security setup.

The security property we care about is not “the vector DB supports metadata filters.” It is **“the application demonstrably enforces current source permissions for every path that can expose the document, including query, direct fetch, context construction, caches and logs.”**

## 13. Tenant and policy drift during ingestion

Document ownership and ACLs may change without the text changing. An ingest pipeline that only hashes document content will miss permission-only updates. For example, a runbook may be unchanged but the source system moves it from a shared team folder to a restricted incident folder. The index must react to the ACL change even though the embedding does not need to change.

Define separate version or freshness signals for:

1. **Content:** parser output, chunks, and representations.
2. **Authorization:** users, groups, sensitivity, owner, and revocation status.
3. **Index generation:** which indexed snapshot is currently published.
4. **Identity:** currently active user and membership claims.

An event-driven connector should emit both content and permission changes. A polling connector needs a documented change-detection and reconciliation strategy, including a response to missed change events. Rebuilding the index without synchronizing ACLs can create a new unauthorized snapshot.

### Failure policy and availability cost

When the authorization provider is unavailable, a system must not automatically return a previously cached sensitive result under an unknown policy state. A conservative design fails closed for documents requiring current authorization. That may reduce answer availability during an outage; it is an explicit reliability-versus-confidentiality trade-off rather than a silent bug.

If you cannot meet the required revocation latency with a particular backend, do not claim that an architecture is safe solely because static negative tests passed. Measure the actual permission propagation path and consider architectural changes.


> **Pause & retrieve:** What happens to a cache entry when the document ACL changes?

## 14. Reproducible lab experiment

> **Reading session 3/3 · ~15 min** — Reproducible lab experiment. Focus on the examples and confirm the stated limitation before continuing.

The laboratory runs entirely offline:

```bash
cd career-forge-rag-m05-c04-lab
python -m unittest discover -s tests -v
python -m rag_authz.runner
python -m json.tool results/evaluation.json
```

It uses ten synthetic documents across ACME and Globex, with overlapping group names and intentionally colliding document IDs. The authorization checks are real Python and SQLite operations; source policies, principals, and content are fixtures, not real company data.

The runner demonstrates:

1. **Tenant isolation:** the same query returns only documents from the authenticated tenant.
2. **Composite IDs:** the same document ID in two tenants resolves to different content.
3. **Group and user grants:** an SRE principal cannot read billing-only records, and a billing principal cannot read SRE-only records.
4. **Scope before top-k:** an authorized SRE source remains available even when an unauthorized candidate has competitive lexical terms.
5. **Tenant override denial:** request metadata cannot change the principal's authenticated tenant.
6. **Direct-fetch denial:** knowing a document ID does not bypass ACL checks.
7. **Cache and revocation:** a cached candidate set must not reintroduce documents after ACL changes.
8. **Context-time check:** a previously retrieved chunk is excluded after revocation or a document version change.
9. **Identity-change check:** removing group membership and clearance changes what may be read immediately within the local store.
10. **Audit hygiene:** the evaluation report records metadata, not the bodies of retrieved documents or the question text.

### What the numbers do—and do not—prove

The automated tests provide evidence that **this specific local implementation** honors its described contracts against the fixture scenarios. They do not measure cross-tenant leakage probability in a real search engine. They do not validate an identity provider, a cloud tenancy arrangement, encryption at rest, race behavior across multiple servers, ANN recall under restrictive filters, LLM behavior, or a response cache shared between processes.

An end-to-end production proof should exercise the exact deployed topology, including index permissions, staging/production differences, source ACL synchronization, and concurrent revoke-versus-query tests. The results of a deterministic demonstration must not be used as a compliance certification.

## 15. Common failure modes and the earliest useful intervention

| Observed symptom | Likely boundary to inspect | First safe engineering action |
|---|---|---|
| Documents from another organization appear in results | Principal-to-tenant mapping; mandatory index filters | Disable affected response path; validate server-derived tenant scope |
| Revoked document appears in a later response | ACL freshness; cached results; context assembly | Block stale candidates; add current-policy recheck and propagation tests |
| Search looks empty even though a user has relevant documents | Filter after `top_k`; wrong group or scope mapping | Compare authorized candidate pool with ranking and inspect policy decision |
| A direct `chunk_id` endpoint reveals content | Incomplete enforcement across endpoints | Apply the same authorization policy to all fetch and export operations |
| Two clients receive the same cached confidential answer | Cache missing identity/permission scope | Invalidate affected cache entries and redesign cache keys/validation |
| Index contains chunks with no ACL metadata | Ingestion drops source permissions | Quarantine affected documents and repair the connector |
| Trace export includes restricted text | Uncontrolled observability data flow | Restrict telemetry, stop body capture, review retention and exposure |
| Group removal takes hours to propagate | Identity/cache sync TTL; connector lag | Specify revocation SLO and test actual update path |

The table identifies likely starting points, not guaranteed root causes. Investigations should use reproducible evidence rather than treating a symptom as proof of one particular defect.

## 16. Designing a realistic test matrix

A reliable quality gate includes positive tests and **negative tests** across identity and policy dimensions. For a real multi-tenant application, expand the lab matrix to cover:

- Distinct tenants with **the same document ID and group name**.
- Same-tenant employees with different group membership, classification, and direct grants.
- Disabled or deleted accounts, expired login sessions, and users moved between groups.
- Direct fetches, batch fetches, citation rehydration, exports, autocomplete, and suggestions.
- Document policy changes without text changes; document edits without permission changes.
- Revocation between retrieval and context assembly; revocation between caching and cache reuse.
- A failed or delayed source ACL sync, a stale index generation, and an unavailable policy service.
- Missing permission metadata; malformed ACLs; documents assigned to an invalid tenant.
- Unavailable model and retrieval providers, so authorization doesn't become weaker during fallback.
- Response logs and traces, ensuring unauthorized bodies never reach observability tooling.

Test the **negative boundary** directly: “Can user X obtain document Y through *any* available read path?” A single successful blocked request is not evidence that every read path has been secured.

## 17. Exercises

### Exercise A — Explicit permission table (foundational)

Given the ACME/Globex fixture, construct a matrix with one row per principal-document pair. Mark expected allow or deny, and give a one-sentence reason. Then verify your predictions by running the unit tests. Identify at least one case where a document is relevant but unauthorized.

**Evidence to submit:** a policy table with at least eight distinct positive/negative cases, plus the test command output.

### Exercise B — Dangerous query scope (applied)

Add a client-side `requested_tenant` parameter to a simulated request and attempt to use it to access the other tenant's documents. Confirm that the trusted tenant remains authoritative. Explain why a metadata filter `tenant_id=...` taken from client JSON is not an authorization control.

**Evidence to submit:** a failing request scenario, expected denial, and explanation of the trusted identity boundary.

### Exercise C — Revocation between stages (applied)

Retrieve a runbook, modify its ACL, and then attempt to build a context from the previously retrieved hits. Show that the revoked chunk is absent. Repeat the test with a group membership removal and a document revision update.

**Evidence to submit:** a test for each type of change and a short explanation of TOCTOU.

### Exercise D — Cache isolation (advanced)

Inspect `ScopedCache` and propose an extension for a multi-process deployment. Describe how cache keys, permission-version propagation, eviction, and concurrent requests would work. Identify the information a cache entry must **not** carry into a different tenant or permission state.

**Evidence to submit:** a cache contract, two negative tests, and a documented revocation guarantee or an explicit limitation.

### Exercise E — Production architecture decision (advanced)

Choose between (a) one shared vector collection with mandatory filters, (b) tenant-specific namespaces, and (c) dedicated per-tenant infrastructure for a hypothetical product with 50 tenants. Make your assumptions explicit. Do not invent performance measurements. Define the criteria and experiments you need to select a solution: filtering semantics, ACL updates, latency, ANN recall, operating cost, and security test coverage.

**Evidence to submit:** a one-page architecture decision record and a test plan.

### Exercise F — Privacy-aware observability (optional)

Design an audit event that helps investigate authorization denials without recording the user question or restricted document body. Explain retention, access rules, incident response, and why plain hashes of small identifiers can still be correlated or guessed.

**Evidence to submit:** a JSON schema, privacy review, and tests for prohibited fields.

## 18. Exit gate and self-check

Before moving on, answer these questions without looking at the code:

1. Why does filtering unauthorized documents **after** `top_k` cause both quality and confidentiality risks?
2. Why can `"sre"` be an insufficient group identifier across tenants?
3. What should happen if the ingestion pipeline cannot determine a document's ACL?
4. Why does a valid citation reference not establish read permission?
5. What changes when the source ACL changes but the content hash remains identical?
6. Why must cached results be checked after a document or group revocation?
7. What limitations prevent this SQLite lab from proving security in a real vector database?

**Suggested pass criteria:** all mandatory lab tests pass; every case in the eight-row policy decision table is justified; no unauthorized content appears in the generated context; and the engineering decision record explicitly distinguishes assumptions from measured evidence.

## 19. Production checklist

- [ ] Identity comes from a validated server-side authentication boundary, not a request-supplied tenant/user/group value.
- [ ] Documents and chunks retain stable tenant-scoped identities and current authoritative ACL metadata.
- [ ] Missing or malformed source permissions fail closed rather than becoming public.
- [ ] Search eligibility is enforced **before ranking and disclosure**; any application-level intermediate access is reviewed.
- [ ] `GET` by document/chunk ID, exports, citations, batch APIs, and summaries use the same policy.
- [ ] User groups, document permissions, revocation and classification changes propagate within a documented SLO.
- [ ] Retrieved hits are rechecked at the final context boundary when policy may change in-flight.
- [ ] Cached results and generated answers have correct identity, tenant, permission, and version scope.
- [ ] Test coverage includes cross-tenant identifiers, negative paths, changes during requests, and stale index states.
- [ ] Logs and traces do not inadvertently carry unauthorized source bodies or sensitive prompts.
- [ ] Cloud search/index service credentials have only the permissions needed for their workload.
- [ ] Security guarantees have been tested against the **actual deployed backend and authentication system**, not just local fixtures.

## 20. References, verification and attribution

### Supplied source (limited coverage)

- `Production-RAG.txt`, approximately **[4:34:32–4:46:30]**: request validation, prompt-injection pattern checks, personal-data masking and response validation. **Important limitation:** this transcript segment does not teach the document-level authorization and tenant-isolation model developed in this chapter.

### Added primary technical references (reviewed 2026-11-24)

1. **OWASP Cheat Sheet Series, RAG Security Cheat Sheet:** [https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html](https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html) — tenant separation, document/chunk ACL metadata, query-time permission checks, caching and leakage risks.
2. **Microsoft Learn, document-level access control in Azure AI Search:** [https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview) — provider-specific document permissions and the difference between access filtering and service roles.
3. **Microsoft Learn, security filter patterns:** [https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search](https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search) — custom security-filter implementation concepts and limitations.
4. **Qdrant, multitenancy:** [https://qdrant.tech/documentation/manage-data/multitenancy/](https://qdrant.tech/documentation/manage-data/multitenancy/) — tenant payload filtering, partitioning and index trade-offs.
5. **PostgreSQL, row security policies:** [https://www.postgresql.org/docs/current/ddl-rowsecurity.html](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) — database-level row policies and privileged-role behavior.

**Verification boundary:** these references support the conceptual and vendor-specific discussion as checked on the date above. Exact product APIs, license availability, previews, managed-service defaults, identity integration, and production configuration must be rechecked against the service version selected for deployment. The lab intentionally implements none of those managed integrations.

---

## Next chapter

**`rag.m05.c05` — Reliability: Timeouts, Retries, Caching and Recovery.** Authorization provides the rules for who may see what. The next chapter asks how to keep those rules intact when indexers, stores, model providers, caches and networks degrade. A fallback that bypasses policy is not a valid reliability strategy.
