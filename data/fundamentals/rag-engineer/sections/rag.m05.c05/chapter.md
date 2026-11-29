---
id: rag.m05.c05
guide: production-rag
module: rag.m05
title: 'Reliability: Timeouts, Retries, Caching and Recovery'
subtitle: Keep RAG available without recycling stale evidence or amplifying failures
level: advanced
kind: operations
priority: core
estimated_read_minutes: 65
estimated_lab_minutes: 100
prerequisites:
- rag.m05.c01
recommended_background:
- rag.m04.c05
- rag.m05.c02
- rag.m05.c04
learning_objectives:
- Apply end-to-end deadlines, bounded retries, backoff, and circuit breakers without amplifying outages.
- Degrade safely without generating unsupported answers or losing freshness and authorization.
- Protect caches and ingestion with permission-aware invalidation and idempotent rollback.
- Test injected failures and describe limits of the local reliability experiment.
source_topics:
- RAG-17
- RAG-18
source_coverage: transcript covers API fallback/retry, in-memory TTL caching, rate limits and observability; detailed deadline
  and correctness contracts supplemented by external references
verification_status: primary reliability/security references reviewed; offline fault-injection lab executed
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m05.c05/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m05.c05.zip
source_original_sha256: 57c1f74e53d84c92755827619e6151b266429e072a07055045feb0b4f095ab9a
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m05.c05.md
---

# Reliability: Timeouts, Retries, Caching and Recovery

> **Engineering question:** Your RAG service usually answers in two seconds. Today the model provider is slow, the retriever sometimes returns an error, and an engineer just revoked access to a confidential runbook. How do you keep the service useful without returning the wrong answer, exhausting your budget, or accidentally resurfacing restricted information?

The reliable response is **not** simply “retry three times, add Redis, and use a backup model.” Those features can help, but they can also amplify an outage or serve obsolete evidence. A production RAG system must know when work is still useful, which operations are safe to repeat, which cached artifacts remain authorized, and which degraded behaviors are acceptable.

Reliability is a **contract about observable behavior under failure**, not a feature checklist. Some requests should succeed after a brief retry. Others should return verified evidence without a generated synthesis. If retrieval is unavailable and no current, authorized evidence exists, the correct response is temporary unavailability—not a plausible-sounding answer produced from memory.

This chapter builds on the service boundaries from `rag.m05.c01`, the observability practices from `rag.m05.c02`, the index lifecycle from `rag.m04.c05`, and authorization-aware retrieval from `rag.m05.c04`. Its companion lab is deliberately small: **standard-library Python, scripted dependency failures, a virtual clock, a permission-scoped in-memory cache, and a transactional SQLite ingestion example**. It makes no network requests and runs no language model. Its numbers are controlled teaching fixtures, not performance measurements.

## 1. Learning objectives and assessment evidence

After studying and completing the lab, you should be able to:

1. Apply end-to-end deadlines, bounded retries, backoff, and circuit breakers without amplifying outages.
2. Degrade safely without generating unsupported answers or losing freshness and authorization.
3. Protect caches and ingestion with permission-aware invalidation and idempotent rollback.
4. Test injected failures and describe limits of the local reliability experiment.

**Evidence required:** code that runs in a clean directory; passing tests for timeout/deadline enforcement, retry exhaustion, rate-limit backoff, cache scope, authorization, and idempotency; a controlled failure report; and a written explanation of at least two deliberate service degradations.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Source orientation: what the supplied course actually teaches → Circuit breakers are admission control, not a retry substitute | ~16 min |
| 2 | Safe degradation: fall back in capability, not in truthfulness → The executable lab: architecture and test plan | ~16 min |
| 3 | Reproduced scenario results → Next chapter | ~16 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Source orientation: what the supplied course actually teaches

> **Reading session 1/3 · ~16 min** — Source orientation: what the supplied course actually teaches. Focus on the examples and confirm the stated limitation before continuing.

The supplied `Production-RAG.txt` transcript discusses an API with security middleware, caching, monitoring, retry/error handling, rate limits and model fallback around **[4:16:44–4:19:13]**. It later demonstrates a cached response and cache expiration around **[4:49:30–4:51:20]**, a primary/secondary model fallback around **[4:55:08–4:56:36]**, and health checks plus `429` rate-limit responses around **[5:06:38–5:22:15]**. Its deployment checklist names exponential backoff, graceful errors, caching and health checks at **[5:41:37–5:42:37]**.

Those segments establish the instructional direction: a service needs fault handling and performance controls, not just a functional prompt chain. However, the transcript does **not** fully specify end-to-end deadlines, how retries affect shared infrastructure, cache keys under permission revocation, or the atomicity of index updates. This chapter adds those contracts using primary HTTP, SRE, AWS and OWASP guidance. These additions should be understood as **verified engineering expansion**, not as claims that the transcript already implemented every protection.

The original material also describes a “production-ready” endpoint after exercising selected checks. Treat that as a demonstration milestone, not as certification. Passing a local test suite cannot establish distributed consistency, fault isolation, or an acceptable error budget in a live deployment.

## 3. The mental model: correctness must survive degradation

Consider five independent requirements:

| Property | Question | Typical failure |
|---|---|---|
| Availability | Can the service produce a useful outcome within its deadline? | Requests hang when the model provider stalls |
| Evidence quality | Does the answer have relevant, sufficient support? | A stale but fluent summary is returned |
| Authorization | May this principal observe these documents now? | A shared cache exposes another tenant's content |
| Freshness | Does the response use a current, active source revision? | A deleted runbook remains in a cache |
| Resource control | Can the service remain useful without overwhelming dependencies? | A burst of automatic retries multiplies traffic |

These requirements are related, but none substitutes for the others. A service can have excellent uptime while returning wrong answers. Conversely, a strict fail-closed policy might preserve information boundaries while reducing availability. Engineering reliability means defining **which property may be traded off, under what conditions, and what response reveals the trade-off to the caller**.

A practical response policy:

| Situation | User-visible outcome | Must not do |
|---|---|---|
| Retrieval succeeded; answer has supported citations | `answered` | Hide missing evidence |
| Retrieval succeeded; model unavailable | `evidence_only` with verified, authorized excerpt | Present an excerpt as an LLM-generated explanation |
| Retrieval succeeded; no authorized evidence | `abstained` | Try unauthorized data to increase recall |
| Retrieval unavailable; no valid cached outcome | `unavailable` | Generate from memory and imply it was retrieved |
| Source citations invalid or output contract broken | `rejected` / controlled error | Cache or display an unverified response |
| Current, permission-scoped cache hit | `answered`, explicitly marked cached | Reuse an entry after ACL or index changes |

The lab models these as **distinct statuses**. In an HTTP service you would map them to a documented schema and appropriate status codes. For example, a dependency outage might map to `503 Service Unavailable`, possibly with `Retry-After`; it should not be represented as a successful grounded answer simply to improve a dashboard.

## 4. Draw the failure boundaries before adding retries

A RAG request typically crosses multiple services:

```text
Caller
  |
  v
API / auth / request validation
  |
  v
Retrieval service ------> search index / vector backend
  |
  v
Context assembly ------> source / ACL / version validation
  |
  v
Model gateway ----------> provider / local inference server
  |
  v
Output + citation validation
  |
  v
Response / telemetry
```

Each arrow has its own failure modes. Search may return a transient error, return no relevant records, exceed its timeout, or produce stale candidates. The model provider may throttle, time out, or return output that fails validation. A source may be revoked after retrieval but before context assembly. A database write may commit before a worker acknowledges completion, leaving a retrying worker uncertain whether to repeat it.

The critical first question is **whether a failure is technical, semantic, or authorization-related**:

- A connection timeout is a transport/availability failure; a bounded retry may help.
- A valid `200` response containing irrelevant chunks is a quality failure; repeating the same request blindly may accomplish nothing.
- A `403` authorization denial is not a transient provider failure; retrying with a broader scope is prohibited.
- An expired document version is a consistency failure; a model fallback cannot repair it.
- An unsupported citation is an output-validation failure; the system should not cache it.

Keep these categories separate in logs, metrics and retry logic. Otherwise, “retry on every exception” turns deterministic bugs and policy denials into extra load.

## 5. Start with an end-to-end deadline

A **timeout** applies to one operation. A **deadline** is the latest acceptable completion time for the whole request. These are different controls.

Suppose the application allows at most **220 ms of simulated work** for a demonstration request. The components might be allocated:

| Stage | Example allocated budget |
|---|---:|
| Authentication and validation | 10 ms |
| Retrieval, including retry | 90 ms |
| Context validation | 10 ms |
| Generation, including retry | 90 ms |
| Output validation / reserve | 20 ms |
| **Total** | **220 ms** |

These values are **illustrative**, not recommended production thresholds. Your real budget should come from an API SLO and latency observations. The budget must account for the sum of work on the critical path, including backoff waits, serialization and network overhead.

A common error is configuring a 500 ms timeout on every dependency of a 300 ms API request. That allows work to continue long after the caller has given up. Another error is configuring a fixed number of retries without checking remaining time. An attempt that cannot finish before the deadline should not be started.

The lab tracks time using `VirtualClock`. For every attempt it computes:

\[
\text{attempt_timeout} = \min(\text{configured_per_attempt_timeout},\ \text{remaining_request_budget})
\]

If the budget has been exhausted, the request terminates. The simulated clock advances by precisely the scripted operation duration, or by the allowed timeout if the operation would run longer. This is an excellent tool for verifying **control flow**, but it is not evidence of real network-level cancellation. In production, cancellation must propagate to HTTP clients, database drivers and model-streaming connections wherever supported.

**Engineering decision:** use an absolute deadline or propagate a remaining budget across service boundaries. Do not reset the deadline whenever another layer retries.

## 6. Retry only when the operation can safely be repeated

A retry policy needs at least four parts:

1. **Classification:** which failures are transient?
2. **Safety:** is repeating the operation idempotent, or protected by an idempotency key?
3. **Budget:** how many attempts and how much time remain?
4. **Coordination:** which layer owns the retry?

Transient examples include temporary network interruptions and some `429`/`503` responses. Permanent examples include invalid input, unsupported model configurations, failed validation and permission denials. Server-provided `Retry-After` information may require waiting longer than the remaining deadline; in that case, fail promptly instead of sleeping past the user-visible limit.

HTTP method semantics also matter. [RFC 9110, §9.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) explains why automatic retries of non-idempotent requests require special care. An inference call might incur cost even when the client sees a timeout, so retrying can create **additional billable attempts**. A document-ingestion write must not create a second copy because the acknowledgement was lost.

A small decision table:

| Failure or request | Retry? | Why |
|---|---|---|
| Read-only retrieval, temporary `503` | Maybe, bounded | Operation is ordinarily safe to repeat |
| Rate limit with `Retry-After` | Maybe, if within deadline | Must respect the provider's pacing signal |
| `400` invalid model input | No | Repetition will not repair invalid input |
| `403` restricted document | No | Authorization failure is not temporary congestion |
| Non-idempotent ingest POST, no key | No automatic retry | Duplicate effects may occur |
| Idempotent ingest job, same key and payload | Possibly | Server can detect and deduplicate the repeat |
| Empty result set from healthy retriever | Usually no blind retry | Could be a data/quality problem rather than a dependency outage |

**Warning:** one successful local retry experiment does not justify applying the same policy to every upstream call. The contract should be attached to the specific operation, not copied across the system.

## 7. Backoff, jitter and retry amplification

Without delays, clients may retry simultaneously against an already overloaded provider. With identical exponential delays, clients may synchronize again on each attempt. **Jitter** introduces variation to reduce that synchronization.

A capped exponential schedule is:

\[
\operatorname{cap}_n = \min(B_{\max}, B_0 \cdot 2^{n-1})
\]

A jitter policy draws a wait inside a bounded interval, often somewhere between zero and that cap. The lab uses a simple seeded variant with waits in the **upper half** of the interval, solely to make testing deterministic. Other jitter distributions are valid; the choice should be documented rather than treated as universal.

Retries can multiply load when several layers retry independently. Consider a request path with an API gateway, a retrieval adapter and an inference adapter. If each layer allows three total attempts, a failing call can create substantially more backend work than the user originally requested. In the extreme, independently nested retry counts multiply.

The AWS Builders' Library article on [timeouts, retries and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter) and the [Google SRE discussion of cascading failures](https://sre.google/sre-book/addressing-cascading-failures/) both emphasize limiting amplified load, particularly during overload.

The lab's retry contract:

```python
from rag_reliability.core import RetryPolicy

policy = RetryPolicy(
    max_attempts=3,      # includes the first attempt
    per_attempt_ms=80,   # virtual attempt timeout
    base_backoff_ms=10,
    max_backoff_ms=50,
)
```

A call can succeed on attempt one, recover on a later attempt, or terminate. No stage is allowed unlimited retries. The `RetryRunner.events` list records which attempts occurred and why. It intentionally does not record raw user questions or document text.

## 8. Circuit breakers are admission control, not a retry substitute

A circuit breaker protects an unhealthy dependency from repeated work:

```text
            enough transient failures
CLOSED --------------------------------> OPEN
  ^                                       |
  | success                               | reset interval elapsed
  |                                       v
  +----------------------------------- HALF_OPEN
                 successful probe          |
                                           +-- failed probe --> OPEN
```

- `closed`: calls normally pass; failures are counted.
- `open`: calls fail immediately without invoking the dependency.
- `half_open`: a limited probe tests whether the dependency has recovered.

A breaker does not answer a user question. It can reduce wasted calls and preserve capacity while the service returns a documented fallback or unavailable response.

The lab includes `CircuitBreaker`, with a configurable transient-failure threshold and recovery delay. Its tests verify that an open breaker blocks calls and that a successful probe closes it. This is a **single-process state machine**. A real deployment must decide whether breaker state is per instance, per provider, per endpoint, per tenant, or coordinated across workers. The lab does not validate those choices under concurrent load.

A subtle policy decision: an upstream `400` caused by invalid input should not count toward **dependency unavailability**. Otherwise one buggy caller can open a shared circuit for healthy traffic. The teaching breaker therefore counts transient failures, not permanent validation errors.


> **Pause & retrieve:** When can retry make an outage or side effect worse?

## 9. Safe degradation: fall back in capability, not in truthfulness

> **Reading session 2/3 · ~16 min** — Safe degradation: fall back in capability, not in truthfulness. Focus on the examples and confirm the stated limitation before continuing.

There are at least three kinds of fallback:

1. **Provider fallback:** use a compatible secondary model when the primary model is unavailable.
2. **Capability fallback:** present a verified source excerpt when generation is unavailable.
3. **Fresh-cache fallback:** use a still-valid, authorized, correctly versioned cached answer.

Each has different guarantees. A secondary model may differ in formatting, context-window capacity, tool support and cost. It must still obey the same output validation, authorization and citation policies. A retrieved excerpt does not interpret the question; label it accordingly. A cache entry is not safe merely because it was valid yesterday.

The lab implements capability fallback only. When retrieval succeeds but the model call fails, it returns:

```text
status: evidence_only
text: Evidence excerpt (not generated): If the worker stops, ...
citations: [runbook-1]
reason: generation_upstream_503
```

This is intentionally less convenient than a fluent answer, but it preserves the boundary between **evidence** and **synthesis**. A production implementation could offer a button to retry generation later, subject to new authorization and freshness checks.

If retrieval fails entirely and no valid cache exists, the service returns `unavailable`, not an answer inferred from prior model knowledge. If the retriever is healthy but no authorized evidence exists, it returns `abstained`. Do not merge these cases into a generic “I don't know”—operators need to know which dependency or policy caused the outcome.

**Important limitation:** the lab checks that generated citation IDs belong to an authorized retrieved set. It does not verify whether the pre-authored answer's claims are actually entailed by those citations. Semantic grounding remains a separate concern from Chapter `rag.m03.c04`.

## 10. Cache keys are part of the security boundary

Caching can reduce latency and model calls, but response caching is riskier than caching public static assets. A response may include text from multiple documents, protected by multiple permissions and subject to changing source revisions.

A cache key based only on the normalized question is unsafe:

```python
# UNSAFE DESIGN: users with the same question can share private answers.
cache_key = question.strip().lower()
```

The lab constructs a key from an explicit tuple:

```text
(tenant, principal, policy_version, index_version,
 model_version, authorized_document_set, question)
```

It hashes the canonical representation so the key itself does not contain the plain question. This is deliberately conservative: it forfeits cross-user cache hits in exchange for easier reasoning about access. A production design might safely share public answers, but only after proving their entire audience can view every cited source.

The [OWASP RAG Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html) advises scoping caches to appropriate user/tenant/permission context. Its [Web Cache Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Web_Cache_Security_Cheat_Sheet.html) covers cross-tenant leaks and stresses that cached authorization decisions require particular care.

A protected cache lookup must consider:

- **Identity and scope:** is the requesting user still the same principal, with the same effective permissions?
- **Document lifecycle:** are the cited document revisions active in the current index?
- **Output format:** does the answer belong to the current model/prompt or schema generation?
- **Time:** has the entry expired?
- **Policy version:** did a revocation or group-membership change invalidate the entry?
- **Content sensitivity:** should this answer be cached at all?

The lab's `ScopedAnswerCache` checks tenant, user, policy version, index version, model version, allowed document IDs, question and TTL. It **does not** implement encryption at rest, distributed invalidation, or automatic policy-version updates. In production, changing permissions must reliably advance the relevant policy version or trigger equivalent invalidation. Otherwise, even a carefully scoped key can become stale.

## 11. TTL is a maximum age, not permission to ignore revocation

Consider a support runbook that has a five-minute cache TTL. A user retrieves it at 14:00; access is revoked at 14:01. The cache entry's TTL is not sufficient grounds to keep serving it until 14:05. The system must either invalidate the entry or revalidate permissions on every return path.

Similarly, if the source document is updated, a cached answer may cite obsolete instructions. Bind entries to a source or index revision, and invalidate or revalidate them as the content changes. In applications with strong deletion requirements, a complete lifecycle includes caches, replicas, backups, logs and retention policy—not only a vector-index delete.

This distinction joins the lessons from `rag.m04.c05` (index lifecycle) and `rag.m05.c04` (authorization). **Freshness cannot be bolted on after response caching.** It is part of the cache contract.

A reliable failure test should demonstrate all three cases:

- Same principal and versions, before TTL: hit is allowed.
- ACL revision changes: the old entry is not reused.
- Source/index revision changes: the old entry is not reused.

The companion lab exercises these paths. It also refuses to cache `evidence_only`, `abstained`, `unavailable` or `rejected` outcomes. That is a conservative **teaching policy**, not a universal rule: negative caching can be useful in production if it is carefully scoped and invalidated. The lab avoids it to keep the correctness argument inspectable.

## 12. Read retries and write retries have different semantics

A retriever typically performs a read: repeating the same scoped search may be harmless, although costly. Ingestion changes persistent state. Repeating ingestion without an idempotency contract can create duplicates, regress document versions or publish a partial update.

A safe ingest command should carry:

```text
trusted tenant identity
stable document ID
source version
operation: upsert or delete
idempotency key
payload fingerprint
```

The receiver checks whether an identical idempotency key and payload have already been committed. If yes, it returns a duplicate acknowledgement without repeating the side effect. If the same key is reused for a **different** payload, it rejects the request. A newer document version may supersede an older one; an older version must not overwrite it after a delayed retry.

In the lab, `IngestStore` uses SQLite and performs both changes—the document row and the idempotency receipt—inside the **same transaction**. The fault injection `fail_before_commit=True` raises an error after the write statements but before commit. SQLite rolls the transaction back, leaving the previous version intact. Running the exact command again with the same key is then safe.

**But be careful:** this proves atomicity only **within that SQLite database**. A production indexing worker that also writes to Qdrant, Elasticsearch or another vector store has at least two persistence systems. A database transaction cannot magically encompass both. Use an outbox or equivalent durable reconciliation design: commit the source state and an indexing event, then let an idempotent worker update the external index, track progress and retry or rebuild as needed.

## 13. A small transaction example

This runs against the lab's real SQLite store:

```python
from rag_reliability.core import IngestStore

store = IngestStore()

assert store.apply("acme", "runbook-1", 1,
                   "Version one", "job-1") == "applied"
assert store.apply("acme", "runbook-1", 1,
                   "Version one", "job-1") == "duplicate"

assert store.apply("acme", "runbook-1", 2,
                   "Version two", "job-2") == "applied"

try:
    store.apply("acme", "runbook-1", 3,
                "Partial version", "job-3", fail_before_commit=True)
except RuntimeError:
    pass

assert store.get("acme", "runbook-1") == (2, "Version two", 1)
store.db.close()
```

The final assertion matters more than the fact that an exception was raised. The service did not publish version 3, and the receipt for the failed attempt did not commit either. A test that only asserts “an exception occurred” would miss a partial-write bug.

The full lab adds tests for duplicate request keys, key reuse with a different payload, stale versions, deletion tombstones, tenant isolation and persistence after reopening the database file.

## 14. Retry configuration is an economic decision

Retries consume dependency capacity and sometimes model tokens. A model request can be billed even if the client receives a timeout, depending on the provider and what completed upstream. Therefore:

\[
\text{Expected request cost} \neq \text{one inference call cost}
\]

A rough accounting model is:

\[
C_{\text{request}} = \sum_{i=1}^{N_{\text{attempts}}} C_i
+ C_{\text{retrieval}} + C_{\text{validation}} + C_{\text{operations}}
\]

You may not know every term. If a provider does not report usage for timed-out calls, mark those costs **unknown or estimated**, not zero. Chapter `rag.m05.c02` introduced this principle for tracing and token accounting.

For capacity analysis, track attempts per logical request, retries by dependency, circuit-open rejections, time-budget exhaustion, provider `429`s, cache hit rate, freshness/ACL invalidation rate and final outcome category. Avoid using a single generic “successful response” metric; an `evidence_only` response is a deliberate degradation, not equivalent to a fully validated generated answer.

Operational controls may include rate limiting, concurrency budgets, admission control, backpressure, bounded queues and request shedding. A breaker can reduce further load on a failing dependency, but it cannot replace capacity planning. A cache can absorb repetitive reads, but it may create a surge of misses after broad invalidation. Consider **cache stampedes** and coordinated refresh in a real distributed design.

## 15. The executable lab: architecture and test plan

The project directory is:

```text
career-forge-rag-m05-c05-lab/
  README.md
  rag_reliability/
    __init__.py
    core.py         # virtual clock, retry, breaker, cache, service, SQLite store
    demo.py         # deterministic failure experiment
  fixtures/
    scenario-contracts.json
  tests/
    test_core.py
  results/
    evaluation.json
    run-summary.txt
    test-results.txt
  MANIFEST.json
```

Run from the extracted lab root:

```bash
python -m unittest discover -s tests -v
python -m rag_reliability.demo
```

There are no paid APIs or optional dependency installs. The generated results are deterministic with a fixed seed. The external references in this chapter describe additional real-world behavior; the lab does **not** claim to have exercised a live HTTP server, an LLM, a Redis cluster, distributed breakers or a vector engine.

### Lab components

**`VirtualClock`:** advances by scripted durations. It makes deadline tests deterministic, not representative of wall-clock behavior.

**`ScriptedDependency`:** consumes events such as `ok`, `transient`, `timeout`, `rate_limit`, and `permanent`. It simulates a dependency's outcome without network requests.

**`RetryRunner`:** enforces bounded attempts, per-attempt timeouts, a shared request deadline, capped backoff with seeded jitter, and `Retry-After` hints.

**`CircuitBreaker`:** refuses calls while open and permits one half-open probe in a single process.

**`ScopedAnswerCache`:** caches only supported answers with authorized citation IDs; scopes entries to identity, versions, permissions and TTL.

**`RagReliabilityService`:** coordinates retrieval and generation fixtures and exposes explicit outcomes. Its post-retrieval authorization validation is **defense in depth**, not a replacement for enforcing document permissions inside the search backend **before top-k**. Review `rag.m05.c04` for that requirement.

**`IngestStore`:** demonstrates idempotency receipts and document updates within one SQLite transaction.

### An important boundary

A deterministic component that checks whether `citation_ids ⊆ authorized_document_ids` cannot establish that the text of an answer is true. It can prevent references to documents the service never retrieved. Semantic support checks still require evaluated claim-evidence pairs or an additional assessment mechanism. Never confuse a structural citation check with grounding evaluation.


> **Pause & retrieve:** What constitutes a safe fallback if the model provider is unavailable?

## 16. Reproduced scenario results

> **Reading session 3/3 · ~16 min** — Reproduced scenario results. Focus on the examples and confirm the stated limitation before continuing.

The provided lab uses **11 request scenarios** plus independent cache, ingestion and circuit-breaker exercises. A representative result is:

| Fault-injection scenario | Final outcome | Retrieval attempts | Generation attempts | Virtual elapsed time |
|---|---|---:|---:|---:|
| Healthy request | `answered` | 1 | 1 | 52 ms |
| Retrieval `503`, then recovery | `answered` | 2 | 1 | 64 ms |
| Retrieval attempt exceeds timeout, then recovery | `answered` | 2 | 1 | 115 ms |
| Model unavailable on all attempts | `evidence_only` | 1 | 3 | 48 ms |
| Retriever unavailable on all attempts | `unavailable` | 3 | 0 | 40 ms |
| Cross-tenant document in response fixture | `abstained` | 1 | 0 | 4 ms |
| No evidence found | `abstained` | 1 | 0 | 5 ms |
| Generated citation refers to unknown document | `rejected` | 1 | 1 | 15 ms |
| Generation exceeds remaining deadline | `evidence_only` | 1 | 1 | 25 ms |
| Provider rate limit with retry hint | `answered` | 2 | 1 | 67 ms |
| Permanent dependency error | `unavailable` | 1 | 0 | 4 ms |

**All times are simulated**. They must not be interpreted as p50/p95 latency, model inference time, cost or throughput. The purpose is to verify that the service makes appropriate *decisions* when a dependency behaves in a particular way.

The structured report also shows:

- **Three recoveries** after a retrieval retry.
- **Two `evidence_only` outcomes**, both intentionally labeled as non-generated excerpts.
- **Two explicit `unavailable` outcomes**, rather than unsupported answers.
- A repeated query that hits the cache without calling a provider.
- A policy-version change that invalidates that hit.
- A TTL expiration that prevents reuse of the old answer.
- An ingestion replay that returns `duplicate` without writing the same version twice.
- A simulated pre-commit error that leaves SQLite at the previous document version.
- A circuit breaker that blocks calls while open and closes after a successful probe.

The exercise does not compute a production availability percentage. Its cases were selected to illuminate behavior rather than sampled from a real traffic distribution.

## 17. Failure modes and the earliest useful intervention

| Observation | Likely boundary | First useful action | Unacceptable shortcut |
|---|---|---|---|
| Many calls exceed total request deadline | Deadline propagation / model latency | Record per-stage time; stop wasted attempts | Increase all timeouts without an SLO |
| Retry traffic spikes during provider outage | Retry coordination / admission control | Limit attempts, add jitter, shed excess load | Add retries in every layer |
| Some users receive another tenant's cached answer | Cache scope / authorization | Disable affected cache, fix key and ACL validation, investigate exposure | Trust that the prompt will hide the content |
| Deleted source still appears in answers | Index + cache freshness | Invalidate source revision and verify all serving paths | Delete only the primary DB row |
| Duplicate ingest events create extra chunks | Idempotency / versioning | Add stable IDs, receipts, duplicate suppression and reconciliation | Assume at-most-once queue delivery |
| Model outage produces fabricated citations | Generation fallback / validation | Return supported evidence-only result or unavailable | Use an unverified model-memory answer |
| Circuit opens due to client validation errors | Failure classification | Exclude permanent errors from breaker health statistics | Count all errors as dependency failures |
| Cache miss surge overwhelms backend | Cache refresh / capacity | Bound concurrency and coordinate refresh | Increase TTL indefinitely |
| Retrieval returns no relevant data but no exception | Quality / corpus coverage | Check data and retrieval metrics | Treat every empty result as a transient outage |

Notice that several conditions are **not fixed by retries**. This is why separating the failure categories in Section 4 matters.

## 18. Observability contracts for reliability

A useful RAG reliability trace should preserve:

```text
request_id
stage: retrieval | generation | validation | cache | ingest
attempt_number
failure_category: timeout | transient | permanent | rejected | none
remaining_deadline_ms
retry_wait_ms
cache_hit / cache_invalidated_reason
current_index_revision
policy_revision (non-secret reference)
response_status: answered | evidence_only | abstained | unavailable | rejected
```

For latency, record actual timings in production, distinguishing queue time from backend time, and include percentiles. For cost, record usage when provided and unknown usage when absent. For traces, limit sensitive attributes and avoid raw document contents or secrets; reliable systems should not increase exposure through instrumentation.

Do **not** log sensitive tenant document text merely to debug an outage. Use a request correlation ID, source IDs or controlled hashes, with appropriate retention and access controls. Document how telemetry is scrubbed and who may inspect it. Both the OWASP RAG guidance and OpenTelemetry's semantic conventions are useful references, but a privacy policy still requires application-specific decisions.

The lab's `RetryRunner.events` deliberately records only stage, attempt, result, wait and virtual time. It omits raw prompts and document bodies. The lab does not export OpenTelemetry spans; that was addressed in `rag.m05.c02`.

## 19. Exercises

### Exercise A — Retry classification (foundational)

For each of these events, classify whether it should be retried: `400 invalid query`, `403 denied`, `503 unavailable`, `429 Retry-After: 1`, empty-but-valid search result and a model answer with invalid citations. Explain **why** the classification depends on operation semantics and remaining deadline.

**Evidence:** a decision table with justification, not simply yes/no flags.

### Exercise B — Deadline exhaustion (applied)

Set a 25 ms total simulated budget. Let retrieval take 7 ms and generation require 400 ms. Run the lab. Explain why an `evidence_only` outcome is safer than a late synthetic answer. Then change the budget and predict the possible number of attempts before running the test again.

**Evidence:** report excerpt and a diagram of where the time went.

### Exercise C — Rate limit and jitter (applied)

Inject one `rate_limit` event with a 28 ms retry hint, followed by success. Show how the final wait is selected. Then change the hint to exceed the remaining deadline. Explain why the service should terminate rather than sleep and retry.

**Evidence:** attempt log and deadline calculation.

### Exercise D — Cache revocation (applied)

Populate a cache for one user. Change only the principal's policy version; verify that the old entry does not match. Repeat with the index version and model version. Finally, discuss what happens if your authorization system fails to advance the version after revocation.

**Evidence:** passing negative tests and a statement of the production dependency on version propagation.

### Exercise E — Idempotent write and rollback (advanced)

Write version 1, replay the identical request, write version 2, and inject an error before version 3 commits. Confirm that version 2 remains active. Reuse the idempotency key with a different payload and explain why the system rejects it.

**Evidence:** SQLite state and test log.

### Exercise F — The external-index problem (advanced)

Design, without implementing distributed infrastructure, an outbox workflow for synchronizing a source database and a vector index. Specify states, idempotency keys, stale-version protection, reprocessing, deletion and reconciliation after a worker crash. Which components provide at-least-once processing? Where must idempotency be enforced?

**Evidence:** sequence diagram and a recovery table. Do not claim the local SQLite transaction tests the external index.

### Exercise G — Circuit breaker fault injection (recommended)

Open a breaker after a transient failure and show that a subsequent call is not sent to the dependency. Advance the virtual clock past the reset interval. Use a successful half-open probe and verify recovery.

**Evidence:** before/after state transitions and call counts.

### Exercise H — Production decision memo (recommended)

Your RAG service has a strict 2-second SLO, a rate-limited provider and confidential customer documents. Propose a retry policy, cache invalidation model, fallback contract, failure taxonomy and observability fields. State what you would test against a real provider before deployment.

**Evidence:** one-page decision memo describing trade-offs and unverified assumptions.

## 20. Exit gate and self-check

A student passes this chapter's technical gate when they can demonstrate all of the following:

- [ ] Correctly distinguish technical unavailability, insufficient evidence and unauthorized evidence.
- [ ] Explain the effect of a **total request deadline** on retry attempts and backoff waits.
- [ ] Show that non-transient errors terminate without unnecessary retry.
- [ ] Show an open circuit refusing calls and a successful half-open recovery probe.
- [ ] Explain why a fallback excerpt must be labeled differently from generated synthesis.
- [ ] Show a cache hit and an ACL/index-version change preventing an unsafe reuse.
- [ ] Show a duplicate ingest request with no duplicate side effect.
- [ ] Demonstrate rollback following a simulated pre-commit failure.
- [ ] Identify at least three guarantees **not provided** by the local lab.

**Suggested pass threshold:** all security and consistency gates plus at least six of the remaining evidence checks. The evaluator should inspect output and explanation, not rely only on the test runner's exit code.

## 21. Production readiness checklist

This list is a **design and validation checklist**, not a claim that the lab has implemented every item.

**Timeouts and retries**

- Define SLO-backed end-to-end deadlines and propagate cancellation.
- Set shorter per-dependency timeouts that fit within the deadline.
- Limit retries per request and across dependency layers; budget their cost.
- Classify permanent vs transient failures and honor reasonable retry hints.
- Test retry amplification and overload, including concurrency and queueing.

**State and correctness**

- Require stable document IDs, source revision checks, idempotent writes and tombstones.
- Implement durable reconciliation for updates across database and external index.
- Validate evidence scope again before context assembly or serving cached results.
- Make cached content sensitive to ACL, source and policy changes.
- Define permitted fallbacks and user-visible degraded statuses.

**Operations and evidence**

- Record attempt-level metrics, circuit state, cache invalidation events and outcome categories.
- Measure latency and real resource usage; do not substitute virtual timings.
- Ensure health/readiness endpoints do not reveal secrets or misstate dependency readiness.
- Load-test failure and recovery behavior with representative workloads.
- Run security and correctness regression tests after changes to cache, index and access policies.
- Document rollback and incident response procedures and assign ownership.

## 22. References, verification and attribution

### Supplied source

- **`Production-RAG.txt`**, selected transcript anchors: `[4:16:44–4:19:13]` (service architecture and resilience features), `[4:49:30–4:51:20]` (TTL caching), `[4:55:08–4:56:36]` (model fallback), `[5:06:38–5:22:15]` (API health and rate limiting), `[5:41:37–5:42:37]` (deployment checklist). These anchors support the **presence and motivation** of these concepts, not the full correctness of every expanded implementation.

### Additional primary engineering references (reviewed 2026-11-24)

1. **AWS Builders' Library**, [Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter) — deadline/retry reasoning, idempotency, retry amplification, jitter.
2. **Google SRE**, [Addressing Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/) — overload, retry amplification, prompt failure instead of wasteful work.
3. **RFC 9110**, [HTTP Semantics, §9.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) — safe retries and idempotent request semantics.
4. **OWASP Cheat Sheet Series**, [RAG Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html) — access boundaries and protected response caching.
5. **OWASP Cheat Sheet Series**, [Web Cache Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Web_Cache_Security_Cheat_Sheet.html) — cross-tenant leakage and secure cache keys.
6. **OWASP Cheat Sheet Series**, [Multi Tenant Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html) — tenant isolation for cached and stored data.
7. **OpenTelemetry**, [Generative AI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/) — shared vocabulary for instrumenting AI operations; actual instrumentation was taught in `rag.m05.c02`, not implemented by this chapter's offline lab.

**Verification boundary:** technical references explain real service and security concerns. The lab verifies **the local control-flow and transaction contracts** only. It cannot prove live provider resilience, distributed consistency, cache privacy under multitenant production traffic, generation truthfulness, or measured response latency. Those require later integration and deployment tests.

---

## Next chapter

**`rag.m05.c06` — Capacity, Cost Controls and Release Readiness.** We will turn reliability decisions into explicit release gates: concurrency and rate budgets, realistic load/soak tests, expense ceilings, measurable failure targets, and a documented rollback procedure.
