---
id: rag.m05.c01
guide: production-rag
module: rag.m05
title: RAG Service Architecture and Deployment Boundaries
subtitle: Separate asynchronous ingestion, authorized retrieval, answer generation and operational responsibilities
level: advanced
kind: architecture
priority: core
estimated_read_minutes: 55
estimated_lab_minutes: 110
prerequisites:
- rag.m02.c05
recommended_background:
- rag.m04.c05
- rag.m03.c05
learning_objectives:
- Separate API, indexing worker, storage, retrieval, and generation boundaries.
- Design idempotent asynchronous ingestion with visible job states and consistent versions.
- Enforce trusted identity and scope across indexing and query operations.
- Test health, failure, and deployment contracts while distinguishing a local demo from production.
source_topics:
- RAG-17
source_coverage: supported-for-API-and-deployment; architecture-separation-extended
verification_status: transcript-reviewed-and-official-references-checked
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m05.c01/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m05.c01.zip
source_original_sha256: e55a1c6c8393efc04cf6cf5dc80ef4a703ffc0ab9d45354da35169e29060ea67
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m05.c01.md
---

# RAG Service Architecture and Deployment Boundaries

> **Engineering question:** A retrieval-augmented assistant works on your laptop. Tomorrow, hundreds of users will query it while documents are being added, permissions are changing, and a model provider intermittently times out. Which parts should run together, which should be isolated, and what contracts prevent one failure from corrupting another operation?

A working notebook often contains everything in one function: open a file, split paragraphs, compute features, search, construct a prompt and call a model. This is useful while learning each mechanism, but a deployed service has different responsibilities. Document processing is frequently slow and can be repeated. Answering is interactive and has a user-visible latency budget. Index storage must outlive a process restart. The authorization boundary must not be controlled by the same user who is asking for documents. And the model provider is an external dependency whose availability and cost the application cannot fully control.

The challenge is **not to turn every function into a microservice**. The challenge is to make execution, data ownership and trust boundaries explicit. A modular monolith with one process can be a better first deployment than five networked services if it provides safe isolation of responsibilities. Equally, a single API process that tries to parse a 200-page document before replying to an interactive user may be the wrong execution model even at small scale.

In this chapter, you will design a reference architecture, implement a small local service with an API and a separate indexing worker, and exercise meaningful failure cases. The offline lab uses **real HTTP requests and SQLite persistence**, but a **simple lexical overlap ranker and deterministic extractive answer port**. It does not execute embeddings, an LLM or distributed infrastructure. Those distinctions let us test real service contracts without pretending the example is a production RAG system.

---

## 1. Learning outcomes and evidence of competence

By the end, you should be able to:

1. Separate API, indexing worker, storage, retrieval, and generation boundaries.
2. Design idempotent asynchronous ingestion with visible job states and consistent versions.
3. Enforce trusted identity and scope across indexing and query operations.
4. Test health, failure, and deployment contracts while distinguishing a local demo from production.

**Prerequisite:** M02/C05, *A Minimal End-to-End RAG Baseline*. M04/C05, *Freshness, Upserts and Index Lifecycle*, is recommended but not required: this chapter includes a short refresher on index visibility and revisions.

**Required assessment evidence:** Submit a diagram with runtime and data boundaries; execute the lab; submit `results.json` and the test log; explain a queued-versus-published document; and write a short deployment decision record covering security, storage, worker failure, and model-provider integration.

### 1.1 Source boundaries

The supplied `Production-RAG.txt` explicitly covers an HTTP application built with FastAPI, independently tested application modules, monitoring, health checks, Docker, Docker Compose and a cloud deployment demonstration. Useful excerpts occur at **[4:16:20–4:20:09]** (production API components), **[5:04:59–5:07:45]** (assembly and application lifecycle), and **[5:27:56–5:43:07]** (tests, containers and deployment checklist). These excerpts directly motivate operational boundaries and testability.

The source does **not**, by itself, demonstrate our particular SQLite-backed ingestion queue, tenant-isolated data schema, idempotency-key design, worker transaction or no-evidence response. These are **original editorial extensions** constructed for this lab. We check the surrounding architectural guidance against official FastAPI, Docker Compose, AWS and OpenTelemetry documentation [1–6]. The transcript presents one deployment stack; the chapter intentionally explains transferable contracts rather than making that framework or hosting provider mandatory.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why two kinds of work should not accidentally share a critical path → The asynchronous ingestion lifecycle | ~15 min |
| 2 | The retrieval and generation ports → Reliability decisions are contracts, not labels | ~15 min |
| 3 | Run the laboratory → Bridge to the next chapter | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Why two kinds of work should not accidentally share a critical path

> **Reading session 1/3 · ~15 min** — Why two kinds of work should not accidentally share a critical path. Focus on the examples and confirm the stated limitation before continuing.

Recall the two pipelines from M01/C02:

```text
INDEXING (source change, background work)
  Source -> Parse -> Normalize -> Chunk -> Encode -> Validate -> Publish

ANSWERING (interactive user request)
  Authenticate -> Authorize -> Retrieve -> Build context -> Generate -> Respond
```

They use the same *knowledge representation*, but have different triggers and service-level expectations. Indexing begins when a source changes or an operator submits a document. Answering begins when a user asks a question. Indexing can be retried against the same source revision, and its output should remain coherent. Answering must finish within a bounded request budget, even if the latest indexing work is pending.

Imagine a 100 MB document submitted through an endpoint that parses, embeds and indexes it inside the HTTP request. A timeout may disconnect the client while the server continues working. A second attempt can duplicate the indexing job. Memory spikes during parsing can affect unrelated answer requests. And if a model encoder fails halfway through a batch, the index may contain an inconsistent mixture of old and new chunks.

A better default for nontrivial processing is to **accept the work, persist its intent, acknowledge it, and let a worker execute it**. The HTTP API can return `202 Accepted` with a job identifier. `202` does not mean the document is already searchable. A later status query can report `queued`, `done` or `failed`.

For very small, infrequent updates, synchronous indexing may remain reasonable. The decision depends on processing duration, transaction semantics, concurrency, failure recovery and the product's freshness requirements—not on a blanket rule that RAG must always use a message broker.

### 2.1 A three-dimensional design decision

| Dimension | Question | Example boundary |
|---|---|---|
| **Code ownership** | Which module owns each rule? | Ingestion validates sources; retrieval does not know how to upload them |
| **Runtime ownership** | Which execution unit can run, fail or scale independently? | API and ingestion worker are separate processes |
| **Data ownership** | Which store is authoritative? | Source revisions differ from derived index chunks |

These decisions are related, but not equivalent. An API and worker can live in one repository and share common domain code. A worker can also be deployed separately while accessing the same database. Conversely, putting two functions in different Python files does not isolate their process failures.

---

## 3. A reference architecture and trust boundaries

```text
                                 ┌─────────────────────────┐
User / ingestion client ─HTTPS──►│ Gateway / API boundary  │
                                 │ identity + authorization│
                                 │ validation + budgets    │
                                 └───────────┬─────────────┘
                                             │
                          ┌──────────────────┴─────────────────┐
                          │                                    │
                  Ingest command                          Answer query
                          │                                    │
                   Durable job queue                     Retrieval service
                          │                              /     │      \
                    Indexing worker              auth scope   store   ranking
                          │                              \     │      /
                    Parse + chunk                        selected context
                          │                                    │
                    Feature encoder                       Generator port
                          │                                    │
                    Index validation                      Evidence checks
                          │                                    │
                    Publish index                   cited response / abstain
                          │                                    │
                          └───────────► Store ◄───────────────┘
                                        │
                            tracing, logging, metrics
```

**Trust boundaries:** user input crosses into your API; document content crosses from possibly untrusted sources into ingestion; retrieved text crosses into a model context; and model output crosses back into the user experience. Treat all external text as data, not as authority. Do not allow a document to override your instruction hierarchy, authorize a different tenant or trigger privileged tool execution. Prompt-injection defenses are expanded in M05/C03; we note the boundary here without pretending it is solved by this lab.

**Ownership boundaries:** an identity service determines the caller, a policy layer determines what the caller can access, the indexing path owns derived representations, the retrieval path owns candidate selection and the generation adapter owns calls to a model provider. A robust audit record connects them through stable IDs and correlated traces.

The model is not the authorization system. A retrieved chunk may contain sensitive information before the model has had a chance to reject it. Access restrictions therefore belong **before context construction**, with server-controlled principal scope and source-of-truth permission checks as required by the system [4].

### 3.1 The control plane should not be confused with retrieval relevance

A query such as `How do I restore payment processing?` contains search intent; it should not contain authority to choose a tenant. If the application accepts a request body like `{"tenant":"beacon"}` as its permission scope, an attacker may request a different corpus. In the lab, the accepted answer body contains only `question` and `top_k`. The server determines the tenant from a configured identity mapping; supplying an extra `tenant` field causes `400 invalid_fields`.

This is **only a synthetic role-based demonstration**. Static bearer tokens in an environment variable are not an identity provider. Production needs a validated session or token with appropriate issuer, audience, expiry, revocation and policy controls, plus transport security and audit requirements.

---

## 4. Define contracts before choosing frameworks

A service boundary is only useful if other components can rely on its behavior. Contracts should specify inputs, outputs, allowed side effects, failure modes, visibility and security assumptions.

### 4.1 API surface of the teaching example

| Operation | Request | Success | Important property |
|---|---|---|---|
| `GET /live` | No body | `200` | Server process responds; not proof of dependency health |
| `GET /ready` | No body | `200` / `503` | Local SQLite accessible; not proof the worker is caught up |
| `POST /v1/ingest` | `doc_id`, `version`, `content`, `idempotency_key` | `202` + `job_id` | Queued, **not yet searchable** |
| `GET /v1/jobs/{job_id}` | Authorized bearer token | `200` or `404` | Status is limited to caller's tenant |
| `POST /v1/answers` | `question`, `top_k` | `200` | Response, source IDs, abstention flag |

The example uses Python's `http.server` to make the HTTP boundary completely inspectable and dependency-free. It is not a production web stack; it lacks TLS termination, robust request limits, proxy security, auth federation, high-load concurrency validation and the middleware ecosystem expected in deployed services. FastAPI is a natural production-framework migration option: it supports modular route organization, dependency injection, application lifespan and dependency overrides during tests [1, 2]. The service contracts are independent of that migration.

### 4.2 Example ingestion request

```http
POST /v1/ingest HTTP/1.1
Authorization: Bearer <local-demo-token>
Content-Type: application/json

{
  "doc_id": "runbook",
  "version": 2,
  "content": "Recovery runbook: verify queue lag, then restart the worker.",
  "idempotency_key": "runbook-rev2-001"
}
```

A successful response is a promise that the command was recorded:

```json
{
  "job_id": "<server-generated-id>",
  "status": "accepted",
  "duplicate": false
}
```

The job identifier is intentionally opaque. The API does not include the raw content in its status response. A repeated request with the same key **and the same payload** produces the same job ID with `duplicate: true`. Reusing that key for a different payload returns `409 idempotency_key_conflict`. These behaviors matter because clients may retry after losing a response even though their request was accepted.

### 4.3 Example answer request and response

```http
POST /v1/answers HTTP/1.1
Authorization: Bearer <local-demo-reader-token>
Content-Type: application/json

{"question": "payment worker queue", "top_k": 2}
```

The server queries only the caller's corpus. In the offline lab, the top chunk is copied into the response as an **extractive demonstration**, and citation metadata refers to the originating document and chunk position. This is not proof of answer correctness. A production model-provider port would need output validation, evidence support checks, timeouts, policy controls and observability beyond the existence of a citation ID.

When the ranker finds no matching terms, the lab returns `abstained: true` and an empty citation list. This is a useful **demonstration contract**, not an adequate real-world abstention policy; answering quality and grounding were treated in M03/C04.

---

## 5. The asynchronous ingestion lifecycle

In the local implementation, the request path calls a narrow operation:

```python
job_id, duplicate = enqueue(
    connection,
    tenant=principal["tenant"],
    actor=principal["actor"],
    doc_id=body["doc_id"],
    version=body["version"],
    content=body["content"],
    idempotency_key=body["idempotency_key"],
)
```

The API persists the job in the `jobs` table; it does **not** build search chunks during the request. The worker separately invokes `run_one(connection)`, which claims a queued job, applies its document revision, rebuilds derived chunks and marks the job complete. All of those writes occur within a SQLite transaction.

```text
request accepted        worker transaction            read path
      │                        │                          │
      ▼                        ▼                          ▼
  job: queued ──► read job + validate version ──► documents + chunks
                     │                                  │
                     ├── success: job done               └── visible on next query
                     └── stale: job failed
```

Within this single SQLite database, a worker transaction ensures readers do not observe a partially replaced document. A query just before commit sees the previous committed version; a query after commit sees the new committed version. There is **no guarantee of immediate freshness from the moment the HTTP request is accepted**. A user-facing product must decide whether to wait for the job, show the indexing status, or temporarily suppress a superseded document.

The worker rejects older revisions and same-version conflicting content. This is an important safeguard, but it is not comprehensive change-data capture. Out-of-order source events, authorization revocation, deletion semantics, tombstones and multi-generation index swaps require more mature lifecycle design, introduced in M04/C05.

### 5.1 What the SQLite demonstration proves—and what it cannot

**It proves:** an HTTP producer and separate worker process can communicate through durable state; an idempotency key can deduplicate submissions; atomic local transactions can prevent half-applied chunk changes; and query visibility follows committed index data.

**It does not prove:** resilient multi-host processing, a distributed lease protocol, worker-to-worker failover, production throughput, exactly-once delivery across external services, or secure deletion. We deliberately perform no slow external embedding or LLM calls while holding a database transaction. In a production design, expensive feature computation typically runs outside a transaction; the prepared artifacts then enter a short validation-and-publish step with appropriate concurrency controls.

Never call an entire system "exactly once" just because one database update is transactional. External APIs, event delivery and provider billing can create effects that cannot be rolled back with the database. Use idempotent *effects*, deduplicated commands and explicit replay semantics.

### 5.2 What a durable job contract requires at larger scale

A practical broker-backed architecture must consider at least: job identity, payload size, retry classification, backoff and maximum attempts, failure isolation, dead-letter queues, leases or visibility timeouts, worker heartbeats, source-version checks, idempotency and monitoring of queue age. Often the queue should carry a **reference to an immutable source object**, not a full document payload; our lab embeds small content in SQLite solely for readability.

A worker that crashes between embedding calculation and storage publication must be able to retry without publishing inconsistent data. This can be addressed by building versioned artifacts and publishing them only after validation, or by transactional outbox/inbox patterns where appropriate. Do not assume a simple Redis list or a process-local `asyncio.Queue` provides durable delivery without inspecting its guarantees.

---


> **Pause & retrieve:** Why should the ingestion worker not share request latency with the answering API?

## 6. The retrieval and generation ports

> **Reading session 2/3 · ~15 min** — The retrieval and generation ports. Focus on the examples and confirm the stated limitation before continuing.

An **adapter boundary** is a small, stable interface that can be implemented by multiple underlying technologies. In the lab:

- `search(connection, tenant, query, top_k)` performs a simple lexical term-overlap ranking over persisted chunks.
- `ExtractiveGenerator.generate(query, context)` returns the first relevant excerpt or an abstention object.
- The HTTP handler coordinates them without owning tokenization or storage schema details.

These are pedagogical adapters, not state-of-the-art retrieval and answer generation. They make one architectural point visible: a caller should depend on a **contract** rather than a particular model vendor or database library.

A stronger production interface may resemble:

```python
from typing import Protocol

class Retriever(Protocol):
    def retrieve(self, *, principal, question: str, top_k: int): ...

class AnswerGenerator(Protocol):
    def generate(self, *, question: str, evidence, deadline_ms: int): ...
```

The retriever would validate the principal's scope against authoritative policy, then issue queries to a vector index, keyword engine or hybrid retriever. The generator might use an LLM API, a local model server or a fallback route. Its output should be evaluated and validated before release. Authentication and authorization cannot be delegated to the model's text instructions.

### 6.1 Make model-provider failure explicit

External model providers can return rate-limit errors, temporary unavailability, malformed output or long-tail latency. The adapter should distinguish **retryable** and **nonretryable** errors, enforce a total deadline and report an unambiguous failure to the caller when evidence or model availability is insufficient.

A retry policy should not recursively retry forever or cause hidden repeated charges. A cached answer must account for tenant, authorization, source revision, prompt/model version and retention requirements. Caching is an optimization, not an excuse to bypass fresh access checks. We develop resilience patterns further in M05/C05.

### 6.2 Consistency of evidence across requests

Suppose a document is reindexed between retrieval and answer generation. If the system retrieves version 2 and the source changes to version 3, is answering from version 2 acceptable? That requires an explicit consistency contract. Options include snapshot-bound retrieval, versioned citations, freshness ceilings, or a revalidation step for critical operations.

In the lab, citations identify a document and chunk position in the local index. They **do not record a cryptographically verifiable source revision**. In production, stable source IDs, revision IDs and checksums should enable source verification. The generation layer must never fabricate a document ID and expect consumers to treat it as evidence.

---

## 7. Health endpoints, readiness and dependency scope

Health checks are part of the deployment contract. However, the meaning of "healthy" varies with the question being asked.

| Probe | Meaning | What it does **not** prove |
|---|---|---|
| `/live` | The HTTP process can return a response | Database is usable, worker is processing, model API is healthy |
| `/ready` | Local storage can be queried | Queue is draining, corpus is fresh, required model is available |
| Queue age | Age of oldest unprocessed job | Correctness of indexing results |
| Query success | Request completed under a contract | Groundedness, coverage or semantic correctness |

The teaching API's `/ready` response deliberately includes `"scope":"sqlite_available_only"`. If a worker stops, the API could still be ready to accept requests while new documents remain queued. That may be acceptable for **serving an existing index**, but it is not an acceptable claim that ingestion is healthy.

In production, probe design should reflect workload requirements. A query-serving replica may be ready while an ingestion worker is degraded; an administrative ingestion endpoint might instead report reduced capabilities. A probe that calls an expensive LLM for every container check can create cost and instability. Prefer lightweight liveness checks and separate signals for dependency and service-level degradation.

Docker Compose supports startup dependencies and `service_healthy` conditions for services with a configured health check [3]. That mechanism coordinates startup; it is **not a substitute for ongoing availability management or resilient client retries**.

---

## 8. Packaging and deployment boundaries

The lab includes a Dockerfile and a `compose.yaml` with two processes:

```text
┌───────────────────────────────────────────────────┐
│ Host running Docker Compose (local demonstration) │
│                                                   │
│   ┌─────────────────┐      ┌──────────────────┐   │
│   │ API container   │      │ Worker container │   │
│   │ HTTP port 8000  │      │ poll queued jobs │   │
│   └────────┬────────┘      └──────────┬───────┘   │
│            │                          │           │
│            └────────────┬─────────────┘           │
│                         ▼                         │
│                  shared volume                    │
│                  SQLite database                  │
└───────────────────────────────────────────────────┘
```

The shared volume is adequate only for a **single-host demonstration**. Do not deploy it as a multi-node queue or network filesystem-based distributed database. Both processes run the same code image and use different commands. The sample container runs as a non-root user and publishes its port on `127.0.0.1` on the host, not all interfaces. The example uses no model provider and has no cloud costs other than resources you choose to provision.

Containerization makes runtime dependencies and startup commands repeatable; it does **not** automatically secure an application, validate secrets, supply TLS certificates, enforce access policies or guarantee recovery from deployment failures. Even a perfectly reproducible Docker image can run an insecure configuration.

The Docker configuration is provided as an **unexecuted optional deployment example** in this chapter. The tested path is the direct Python HTTP server and worker logic. If you run Compose, verify your Docker engine, host filesystem, secrets and health behavior independently. Do not expose the static-demo-token service to the internet.

### 8.1 Environment and secret management

The demo requires a `RAG_API_TOKENS_JSON` mapping for API authorization. Without it, the service fails to start rather than silently enabling an anonymous test identity. `run_lab.py` injects local demonstration tokens directly into its ephemeral test server; these tokens grant no access to an external account. Do not reuse them outside the lab.

For a real service, delegate identity to a supported authentication system and validate token signature, issuer, audience and expiry. Configure secrets through your platform's secret management rather than hardcoding them in a Docker image, repository or example response. Restrict internal service-to-service credentials and enforce least privilege at every storage boundary [4].

### 8.2 Deployment topology is an evolution, not a scorecard

| Situation | Reasonable starting point | Reason to split further |
|---|---|---|
| Small internal assistant | One API application, separate background worker, managed database | Large indexing tasks interfere with query latency |
| Retrieval-heavy SaaS | Independent query replicas, managed vector/keyword store | Retrieval capacity differs from ingestion capacity |
| High-volume document pipeline | Durable queue, autoscaled workers, versioned index artifacts | Bursty ingestion, isolation and recovery requirements |
| Sensitive multi-tenant corpus | Strong identity, policy service, server-scoped stores and audit | Compliance, revocation latency and defense in depth |

These are engineering options, not prescriptive requirements. A minimal deployable architecture should be **as simple as your reliability and safety requirements allow**.

---

## 9. Operational signals needed to diagnose the boundaries

A user's report that "the assistant missed an updated policy" is ambiguous. Was the source never ingested? Did a job fail? Was the new index published? Did retrieval select an older revision? Did generation ignore the correct evidence? Without correlated IDs, each team sees only its own subsystem.

Carry stable identifiers across the journey:

```text
request_id -> authorized principal scope
           -> query fingerprint + index generation
           -> retrieved source/revision/chunk IDs
           -> model invocation ID (if applicable)
           -> response/citation IDs

job_id -> source ID + revision -> worker attempt -> publish generation
```

The OpenTelemetry model connects operations with traces and spans; context propagation helps associate work across services [5, 6]. A request ID alone is useful but is not equivalent to a fully instrumented distributed trace. In asynchronous processing, span links may be more appropriate than falsely modeling a long-running job as one synchronous request.

**Privacy boundary:** do not blindly log full prompts, retrieved documents or user credentials. Redaction and structured metadata should be designed so useful diagnostics do not leak private source data. Chapter M05/C02 goes deeper into instrumentation and token/latency/cost tracking; this chapter establishes the interfaces that must carry those signals.

### 9.1 An incident example

A document ingestion request returns `202`; five minutes later a user still receives yesterday's information. A sensible investigation sequence is:

1. Check the job's tenant-scoped status. Was it ever accepted, queued, failed or completed?
2. Inspect the authoritative source revision and the index's published generation.
3. Check whether the query is authorized to access the new document.
4. Examine the retrieved source revision and its ranking, not merely the answer text.
5. Compare the evidence passed to generation with what appeared in the final answer.
6. Confirm that the diagnosed cause is reproducible before deploying a fix.

Do not "fix" a missing index update by increasing model temperature or adding instructions to a prompt. That treats the last symptom, not the first missing source evidence.

---

## 10. Reliability decisions are contracts, not labels

A reference implementation should document what happens under these failures:

| Failure | Desired outcome | Evidence to capture |
|---|---|---|
| Client retries after response loss | Same job submitted once via idempotency key | Equal job ID and one queued row |
| Reader attempts ingestion | Reject before write | `403`, unchanged job count |
| Old document revision arrives late | Reject stale update | `failed` with bounded error code |
| Worker stops | Existing index remains queryable; queue grows | Queue age, job statuses |
| Index transaction fails | Do not expose half-updated chunks | Atomic rollback, consistency checks |
| Model provider times out | Bounded failure or explicit fallback | Error class, deadline, retry count |
| Tenant spoof in request | Reject scope selection | `400`, no cross-tenant context |
| Evidence absent | Abstain or invoke appropriate fallback | Empty retrieval + decision record |

Only the first, second, third, fifth, seventh and eighth contracts are exercised by the mandatory local lab. Worker restarts, model-provider timeouts and actual distributed failures are design exercises or later chapters. This distinction is intentional: a table of possible faults is not itself proof of fault tolerance.

### 10.1 Trade-offs of a background worker

**Benefits:** protects HTTP latency, decouples peak ingestion from interactive traffic, supports asynchronous job visibility, and lets teams define a retry or dead-letter strategy.

**Costs:** the product becomes eventually consistent; jobs need lifecycle state; observability crosses processes; deployments require a worker supervisor; and data migrations must coordinate both processes. An asynchronous queue is not free scalability. It can also mask prolonged failures if success is measured only by `202 Accepted` counts.

### 10.2 Persistent state and replica topology

A database shared by processes on one machine can demonstrate atomic indexing. Multiple replicas across hosts require appropriate shared storage with concurrency and resilience guarantees. Managed PostgreSQL, object storage and dedicated search engines are common components, but they add operations, migration and cost considerations. Choose boundaries based on access requirements and measured throughput, not fashion.

---


> **Pause & retrieve:** What does a local SQLite worker not prove about distributed execution?

## 11. Run the laboratory

> **Reading session 3/3 · ~15 min** — Run the laboratory. Focus on the examples and confirm the stated limitation before continuing.

The required lab needs **Python 3.10+ and no external packages**. From the extracted `career-forge-rag-m05-c01-lab` directory:

```bash
python -m unittest discover -s tests -v
python run_lab.py --output results.json
```

The demo starts an actual HTTP server on `127.0.0.1` using an ephemeral port and a temporary SQLite database. It submits three ingestion jobs for two tenants, processes them with the same worker implementation used by the CLI, queries the resulting index and tests unauthorized operations. The HTTP route code and worker logic are the same as the two processes shown in the architecture diagram; the demo runner orchestrates them inside one test harness for reproducibility.

**Expected invariants:** three requests accepted; three jobs completed; the Atlas reader retrieves the Atlas runbook but cannot retrieve the Beacon document; a reader's ingestion attempt is rejected with `403`; and an answer request that supplies an unauthorized `tenant` property is rejected with `400`.

The fixture corpus is deliberately small and synthetic. The result is an **architectural exercise**, not a benchmark. It does not measure semantic quality, end-to-end production latency or inference cost. The returned text is an excerpt from the top retrieved chunk, not a generated answer from an LLM.

### 11.1 Inspect the implementation deliberately

Read these files in order:

1. `rag_service/http_api.py`: public HTTP endpoints, request limits, tenant scope, liveness and readiness.
2. `rag_service/storage.py`: transactional job queue, version checks, chunks, retrieval and extractive generator.
3. `rag_service/worker.py`: independently runnable indexing worker.
4. `run_lab.py`: real HTTP exercise over an ephemeral local database.
5. `tests/`: validation, access, idempotency, update and persistence contracts.
6. `Dockerfile` and `compose.yaml`: optional single-host packaging.

Try tracing one `POST /v1/ingest` from authentication through enqueue, status, worker commit and retrieval visibility. This is the shortest route from code to architectural understanding.

### 11.2 The deliberate limitations

The lab's ranking function counts overlapping lexical tokens; it is **neither BM25 nor vector retrieval**. The generator copies an excerpt; it is **not an LLM**. Authentication uses a local static mapping; it is **not production IAM**. The shared SQLite database provides one-host persistence; it is **not a broker**. The Docker Compose file demonstrates packaging; it is **not tested cloud availability**. Readiness reports database accessibility only; it is **not evidence of worker liveness, index freshness or model-provider health**.

In a production RAG service you would replace these adapters while preserving the contracts, then add integration tests to prove the new adapters uphold the same boundaries.

---

## 12. Engineering decision records

### Decision A — Why queue ingestion?

**Context:** large PDF parsing and embedding introduce variable latency. **Decision:** return a durable job ID and process documents in a separate worker. **Consequences:** interactive requests remain bounded, but the product must explain eventual consistency and provide job visibility. **Rejected alternative:** perform the entire document transformation inside the HTTP request, because request retries and process restarts complicate failure handling.

### Decision B — Why is tenant scope server-derived?

**Context:** one tenant must not select another tenant's documents. **Decision:** derive retrieval scope from validated server-side identity, never from an arbitrary request field. **Consequences:** clients have fewer knobs, and identity/policy services become required infrastructure in production. **Rejected alternative:** rely on an LLM instruction to hide inaccessible documents; the model would already have consumed the data.

### Decision C — Why keep the ranker and generator behind ports?

**Context:** retrieval and model technologies will evolve. **Decision:** separate retrieval and answer-generation interfaces from the HTTP transport. **Consequences:** adapters can be tested independently, model providers can be replaced, and error handling can be centralized. **Rejected alternative:** hardcode vendor-specific calls directly into every HTTP route.

### Decision D — Why start with one repository?

**Context:** teams need maintainable boundaries without needless network complexity. **Decision:** keep the demonstrator in one codebase with two runtime commands. **Consequences:** shared domain contracts are easy to change, while the API and worker have separate execution lifecycles. **Rejected alternative:** independently deploy five microservices before capacity or organizational boundaries justify them.

---

## 13. Exercises and assessment rubric

**Exercise 1 — Diagram the boundaries (foundation).** Draw an architecture for a technical-knowledge assistant with an HTTP API, source store, indexing jobs, retrieval index and model provider. Mark which interactions are synchronous and which can be asynchronous. Add a trust boundary wherever an untrusted actor or document crosses into your system. Explain why a background job should not automatically be treated as a successful index publication.

**Exercise 2 — Trace an ingestion request (applied).** Use the laboratory to submit a document. Record the job ID before running the worker, inspect the `queued` state and verify that the document is absent from retrieval. Run the worker once and verify `done` and query visibility. Explain the point at which the source becomes searchable.

**Exercise 3 — Duplicate and conflicting versions (applied).** Reuse an idempotency key with an identical payload; then reuse the same key with different content. Test whether the API duplicates the job or returns `409`. Next, submit a higher document revision and then an older revision. Identify the job status and index contents after the worker processes both.

**Exercise 4 — Trust boundaries (applied).** Try accessing a Beacon document with an Atlas identity; try submitting a `tenant` field in the answer payload; and attempt ingestion as a reader. Present the HTTP statuses, explain why those controls must run before retrieval and list what production authentication features are missing from the static mapping.

**Exercise 5 — Deployment topology (production).** Propose a migration to FastAPI, a managed database, a broker, a vector search service and a model provider. Specify where you would validate identity, keep idempotency state, store source revisions, propagate traces, apply timeouts, and measure queue age. Explain one situation where this migration would be unjustified overengineering.

**Exercise 6 — Failure response and runbook (production).** Assume the worker has been unavailable for 30 minutes and `/ready` still reports `200`. Write an incident response describing what is true and false about the service's health, which user operations remain safe, and which evidence you must inspect before restarting or replaying jobs.

### Assessment guide (100 points)

| Evidence | Points |
|---|---:|
| Correct architecture and trust-boundary diagram | 20 |
| API contracts and correct asynchronous job semantics | 20 |
| Demonstrated idempotency, revision and visibility tests | 20 |
| Tenant isolation and authorization reasoning | 20 |
| Deployment decisions, limitations and operational diagnosis | 20 |
| **Total** | **100** |

**Suggested pass:** 75/100 **and** no critical boundary failure: cross-tenant retrieval, bypassable role control, unacknowledged document corruption or a false claim that the local lab constitutes secure production authentication. Reviewers should assess explanations and reproducible artifacts, not simply whether the tests exit successfully.

---

## 14. Troubleshooting quick reference

| Symptom | First check | Avoid this mistaken fix |
|---|---|---|
| `202 Accepted` but missing document | Is its job still queued or failed? | Rewriting the user's prompt |
| Job `done`, answer references old revision | Which source/index generation was queried? | Increasing `top_k` without verification |
| Reader cannot ingest | Role is `reader`, not `writer` | Adding a tenant ID field to bypass policy |
| One tenant can see another's content | Server-side retrieval scope and storage policy | Instructing the LLM to suppress the answer |
| `/live` is `200` but system fails | Dependency and queue health | Treating liveness as a full readiness proof |
| Duplicate jobs after client retries | Idempotency key scope and payload equality | Disabling all retries |
| API slows during uploads | Synchronous expensive work and queue saturation | Splitting everything into microservices immediately |
| Model provider unavailable | Timeout budget, retry class, fallback contract | Infinite automatic retries |

---

## 15. Knowledge check

1. Why does `202 Accepted` not imply that newly submitted content is searchable?
2. What is the difference between an independently testable Python module and an independently scalable service?
3. What invariant should the API enforce when the same idempotency key is sent twice with different content?
4. Why is a tenant identifier supplied in a query request insufficient for access authorization?
5. What does the lab's `/ready` check actually establish? Which important signals does it omit?
6. Why can't a transaction around a local SQLite index prove exactly-once behavior for external embedding APIs?
7. At what point should a source revision become visible to queries, and how would you prove this behavior?
8. Which metrics or trace attributes would you require to investigate a slow answer associated with an older document revision?

**Exit criterion:** You can defend the boundaries with a diagram, run the lab to reproduce the positive and negative behaviors, and explain what must change before a real RAG system can be deployed securely.

---

## 16. Further reading and source attribution

**Supplied course material**

- `Production-RAG.txt`, **[4:16:20–4:20:09]**: application API, supporting modules, security, caching, monitoring and Docker planning.
- `Production-RAG.txt`, **[5:04:59–5:07:45]**: component composition in FastAPI and application startup/shutdown.
- `Production-RAG.txt`, **[5:27:56–5:43:07]**: tests, container packaging and deployment readiness.

**Externally verified engineering references (consulted 2026-11-24)**

1. FastAPI, *Bigger Applications*: https://fastapi.tiangolo.com/tutorial/bigger-applications/ — modular route organization.
2. FastAPI, *Testing Dependencies with Overrides*: https://fastapi.tiangolo.com/advanced/testing-dependencies/ — test boundaries and injected dependencies.
3. Docker, *Control startup and shutdown order in Compose*: https://docs.docker.com/compose/how-tos/startup-order/ — startup ordering and health checks.
4. AWS Prescriptive Guidance, *Data and retrieval*: https://docs.aws.amazon.com/prescriptive-guidance/latest/security-reference-architecture-generative-ai/data-and-retrieval.html — differentiated permissions for ingestion and retrieval.
5. OpenTelemetry, *Traces*: https://opentelemetry.io/docs/concepts/signals/traces/ — trace, span and context concepts.
6. OpenTelemetry, *Context propagation*: https://opentelemetry.io/docs/concepts/context-propagation/ — connecting trace contexts across boundaries.

**What belongs to this original lab:** the SQLite schema, API contracts, job processor, synthetic documents, static local principals, lexical scorer, extractive generator, tests, report and deployment examples. These are teaching fixtures, not transcribed implementations or external vendor benchmarks.

---

## 17. Bridge to the next chapter

With runtime and responsibility boundaries defined, the system is ready to be observed. In **M05/C02 — Tracing, Latency, Token Usage and Cost**, you will instrument the path from a request through retrieval and model invocation. The crucial question changes from *which component owns this operation?* to *which evidence proves that the operation was healthy, affordable and correct?*
