---
id: rag.m05.c02
guide: production-rag
module: rag.m05
title: Tracing, Latency, Token Usage and Cost
subtitle: Make each RAG request explainable without exporting private content
level: advanced
kind: operations
priority: core
estimated_read_minutes: 58
estimated_lab_minutes: 100
prerequisites:
- rag.m05.c01
- rag.m03.c05
learning_objectives:
- Design privacy-aware traces and spans across retrieval, context, generation, and validation.
- Interpret stage timing and tail latency without overclaiming SLO conformance.
- Account for reported tokens, cached tokens, missing usage, and versioned price assumptions.
- Produce redacted telemetry and explain cost reconciliation and release checks.
source_topics:
- RAG-18
source_coverage: supported-with-provider-and-security-verification
verification_status: primary-transcript-reviewed-and-official-docs-checked
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m05.c02/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m05.c02.zip
source_original_sha256: 3a0bd88ea6df20c7fe6e7d878978eb27c6d21d8c28641c7545b7df65f5f18772
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m05.c02.md
---

# Tracing, Latency, Token Usage and Cost

> **Engineering question:** An assistant answers the wrong question after 1.7 seconds. Was retrieval slow? Did the model receive the correct context? Was the request expensive because it used an oversized prompt, because it retried a provider call, or because the output was long? Can you answer those questions from telemetry without recording the user's private documents?

A service can return `200 OK` while producing an unhelpful answer. It can also return a correct answer at an unacceptable latency or cost. Logs that say only `request complete` do not tell an operator which stage created the problem. The answer is to make the RAG execution **observable**: record a coherent representation of operations, timing, usage, errors and outcomes, then examine that representation alongside quality-evaluation evidence.

Observability is not the same as capturing everything. A full prompt or retrieved document pasted into a trace can be a privacy incident waiting to happen. Nor does observability mean connecting a service to one particular dashboard. The transferable knowledge is how to define a **trace**, attach **spans** to the right work, propagate context across boundaries, calculate meaningful operational metrics, and protect sensitive content.

This chapter builds on M05/C01, where an HTTP API and an indexing worker had separate responsibilities, and M03/C05, where we learned to investigate failures with reproducible evidence. The new capability is to make **one request and its stages independently inspectable**. We will build a small dependency-free tracer, measure a fully synthetic sequence of requests, and validate a separate example using the **real OpenTelemetry Python SDK**. No external service and no LLM inference are required.

---

## 1. Outcomes and proof of competence

By the end of this chapter, you should be able to:

1. Design privacy-aware traces and spans across retrieval, context, generation, and validation.
2. Interpret stage timing and tail latency without overclaiming SLO conformance.
3. Account for reported tokens, cached tokens, missing usage, and versioned price assumptions.
4. Produce redacted telemetry and explain cost reconciliation and release checks.

**Required assessment artifact:** a redacted trace showing an API request linked to a retrieval span and model-call span, a metric report with latency/error/token/cost fields, a diagnosis of two synthetic incidents, and a brief decision record covering privacy, sampling and measurement limitations.

**Prior concepts:** M05/C01 supplied service boundaries and M03/C05 supplied failure investigation. You should already understand what retrieval, context assembly and answer generation do. No knowledge of an observability vendor is assumed.

### 1.1 What is supported by the supplied material?

The supplied `Production-RAG.txt` discusses token budgets and usage tracking at **[2:13:50–2:19:23]**, tracing, metrics, and evaluation at **[2:21:51–2:29:48]**, and structured logs and instrumentation at **[4:04:36–4:16:05]**. These passages motivate the chapter's emphasis on budget visibility, stage-level tracing, request counts, latencies, errors, and per-run cost. The source demonstrates LangSmith as a tracing tool. It does not prescribe our particular event schema, synthetic test fixture, redaction policy, pricing rates, OpenTelemetry SDK code, or percentile calculator. Those are editorial additions built for the learning exercise.

The transcript also uses illustrative timing and pricing examples, sometimes treating token estimates as sufficient for guards. We will **not** treat those numbers as benchmarks or use word-count heuristics as billable token totals. Provider usage formats, current observability conventions and privacy controls are checked against official documentation [1–7].

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | A mental model: logs, metrics, traces, and evaluation → Token accounting: estimates, reported usage and unknowns | ~15 min |
| 2 | Cost calculations: price cards are assumptions → Trace hygiene: observability without indiscriminate retention | ~15 min |
| 3 | Operational dashboards and alert contracts → Source notes and reference map | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. A mental model: logs, metrics, traces, and evaluation

> **Reading session 1/3 · ~15 min** — A mental model: logs, metrics, traces, and evaluation. Focus on the examples and confirm the stated limitation before continuing.

Imagine this request:

> “Which approved runbook explains how to restore the billing service after error ECONNREFUSED?”

A RAG implementation might authorize access, search the index, assemble two snippets, call a model and validate citations. You need four complementary forms of evidence:

| Signal | Question it answers | Example |
|---|---|---|
| **Log** | What discrete event happened? | `generation_timeout` in a structured event associated with trace X |
| **Metric** | How often or how much? | p95 request latency over a defined population |
| **Trace** | Which operations made up this execution? | `rag.request → retrieval.search → model.call` |
| **Evaluation** | Did the system do the right thing? | Required runbook present, claim supported by cited evidence |

An error log is not a quality judgment. A request with low latency can still produce a wrong answer. Conversely, a wrong answer need not throw an exception. Pair operational signals with the quality tests introduced in M03, rather than using token count or latency as a proxy for correctness.

A useful division of responsibilities is **traces for individual causal journeys**, **metrics for populations and trends**, and **evaluations for correctness and usefulness**. Logs bridge them by recording discrete events with correlation identifiers. A dashboard composed exclusively of averages loses individual failures; a dashboard showing only individual traces cannot answer how frequently a failure happens.

### 2.1 A trace is a tree, not just a request ID

A trace associates operations belonging to one logical activity. Each **span** records a named operation, a start and end time, a parent relationship, a status and selected safe attributes.

```text
Trace ID: 000...001
rag.request                 112 ms
├── auth.check                3 ms
├── retrieval.search         20 ms
├── context.assemble          4 ms
├── model.call               80 ms
└── citations.check           5 ms
```

Every child has its own span ID and points to the parent span ID. A request ID alone helps group logs, but does not distinguish *which stage* caused a delay. Trace IDs are also not user identities, tenant IDs, authorization tokens or proof that a request is legitimate. Their job is correlation.

Do **not** assume that adding child durations always yields the root duration. Our first example is sequential, so `3+20+4+80+5=112 ms`. In a production trace with parallel retrievers, spans can overlap. Summing overlapping durations double-counts elapsed time. Investigate the critical path, concurrency and waiting time instead.

### 2.2 Define boundaries at operations with meaningful ownership

A small RAG service can start with:

```text
rag.request
  ├─ auth.check
  ├─ retrieval.search
  │    ├─ bm25.search          [optional]
  │    └─ vector.search        [optional]
  ├─ retrieval.rerank          [optional]
  ├─ context.assemble
  ├─ model.call
  └─ citations.check
```

Use stable operation names rather than embedding the query, document ID or user name into span names. Good names represent **types of work**. Put a small number of bounded values in attributes, such as `rag.stage=retrieval` and `rag.retrieved_count=3`. Capture separate spans for steps that have independent failure modes or latency budgets. Do not create a span for every trivial arithmetic operation; over-instrumentation adds noise and storage cost.

Consider indexing too:

```text
rag.ingest_job
  ├─ source.read
  ├─ document.parse
  ├─ chunks.create
  ├─ embeddings.batch
  └─ index.publish
```

The ingest job often runs after the HTTP request that scheduled it has ended. Do not fabricate a single continuous parent span if these are distinct executions separated by a queue. Record a **job correlation identifier** or use a trace *link* where supported; preserve the actual queue and worker boundary. In distributed systems, propagation carries execution context across services but does not grant authorization [2].

---

## 3. Timing: one request, many clocks

For an individual span, duration is conceptually:

\[
L_\text{span} = t_\text{end} - t_\text{start}.
\]

Use a monotonic clock for elapsed-time measurements inside one process. Wall-clock timestamps remain useful for finding when an event happened, but wall clocks can be adjusted by synchronization or system configuration. The lab deliberately injects a fake monotonic clock so results are deterministic. In deployed software use the tracing library's timing machinery and appropriate exporters rather than writing a homegrown clock API.

**Request latency** is not interchangeable with **model latency**. A 1.7-second request may include a model call of 1.2 seconds, retrieval of 0.3 seconds and everything else of 0.2 seconds. Tuning the fastest part will not meaningfully improve the user experience. Nor does model latency necessarily equal time until first token: streaming responses have additional dimensions such as time-to-first-token and time to completion.

### 3.1 Percentiles tell different stories from averages

Given five request durations in milliseconds:

```text
80, 90, 100, 120, 1000
```

The mean is `278 ms`, while the median is `100 ms`. That difference matters: the outlier is lost if you report only the median and distorted if you rely exclusively on a mean. A p95 statistic approximates the duration at which 95% of requests are at or below a threshold, depending on the calculation method. Different tools use different percentile estimation methods. The lab uses **nearest rank**, where a sample of size \(n\) selects sorted position \(\lceil 0.95n\rceil\). It is easy to audit, but p95 from eight requests is not a reliable basis for an SLO claim.

Segmentation is also essential. Combine requests with no model call, cache hits, and long generation calls into one latency histogram only if the aggregate is actually what the consumer needs. For bottleneck analysis, segment by **operation type**, **safe route class**, **model alias**, and **retrieval strategy**. Avoid high-cardinality attributes such as raw queries or personal identifiers in metric labels; they can create cost and privacy problems.

### 3.2 Timeout budgets and stage boundaries

A hypothetical request budget might be:

| Stage | Illustrative maximum | Intervention to consider |
|---|---:|---|
| Authorization | 50 ms | Profile identity service and cache policy |
| Retrieval | 250 ms | Inspect filters, ANN settings and remote I/O |
| Context assembly | 75 ms | Bound chunk count and deduplicate excerpts |
| Generation | 1,500 ms | Reduce output requirements, evaluate faster models |
| Citation validation | 75 ms | Cache safe metadata and avoid repeated reads |

**These values are examples, not measured or universal targets.** They cannot simply be summed into a production SLO without considering concurrency, queueing, retries, streaming, and network overhead. A design document should distinguish per-stage budgets, user-facing deadlines, and the observable population used to verify them.

---

## 4. Token accounting: estimates, reported usage and unknowns

In LLM operations, “the number of words we sent” is not the same as billable input tokens. Tokenization depends on the model and request representation. Prompts may also contain hidden formatting, tool schemas, images or other input types. The original transcript correctly emphasizes token budgeting, but its word-based approximation is best treated as a **preflight guardrail**, not a billing ledger.

Use provider-reported usage fields when they exist. For a common text-generation response, you may see:

```json
{
  "input_tokens": 480,
  "output_tokens": 120,
  "cached_input_tokens": 120,
  "source": "provider_reported"
}
```

Here **cached input tokens are a subset of input tokens**; the uncached input count is `480 − 120 = 360`. Adding `480 + 120 + 120` as total tokens would double-count the cached portion. The actual API schema and availability of caching or other categories vary by provider and model. Some output usage includes internal reasoning tokens or other billable units [4]. The lab normalizes only a simple text-style record.

### 4.1 Missing usage is not zero usage

The provider may fail after processing a request, a stream may end unexpectedly, or a response may omit a usage field. In any of these cases, you cannot assume the request incurred zero cost. A trustworthy report has at least three states:

1. **Reported:** the provider returned usage metadata.
2. **Estimated:** usage was inferred from a tokenizer or local heuristic, identified as such.
3. **Unknown:** no reliable usage information is available.

A successful local cache hit that bypassed the provider call can have a **known zero model-call cost** for that event. An attempted provider call that failed with missing usage is **unknown**, not zero. Keep these apart in reports.

For a batch of requests, publish coverage: `model_calls=5`, `with_usage=3`, `missing_usage=2`. A dashboard showing only “tokens used: 1,440” without telling you two calls are missing usage misleads readers. Also distinguish retries from unique logical requests: each actual provider attempt may incur usage, whereas a logical request trace should not be counted twice merely because its parent and child spans both carry aggregated values.

### 4.2 Budgeting happens before and after the request

A sensible serving pattern is:

```text
(1) Estimate the maximum possible request footprint
(2) Compare it with the request's token and spending budget
(3) Reject, truncate or route if outside safe limits
(4) Execute the provider request
(5) Record actual provider usage when available
(6) Reconcile remaining budget with observed usage
```

Preflight estimates are often conservative. Actual usage can differ. A robust cost gate must also consider concurrency: ten requests that individually pass a per-request limit can collectively exceed a daily budget. That issue will return in M05/C06. For this chapter, the essential principle is **record the estimate and the outcome separately**, never silently replacing missing data with an estimate of zero.

---


> **Pause & retrieve:** How should missing token usage appear in a cost report?

## 5. Cost calculations: price cards are assumptions

> **Reading session 2/3 · ~15 min** — Cost calculations: price cards are assumptions. Focus on the examples and confirm the stated limitation before continuing.

Token-based cost estimation requires token counts and model-specific rates. A simplified teaching formula is:

\[
\widehat C = \frac{(I-C)P_i + CP_c + OP_o}{10^6}
\]

where:

- \(I\): input tokens, including cached input.
- \(C\): cached input tokens.
- \(O\): output tokens.
- \(P_i\), \(P_c\), \(P_o\): respective **fictional USD prices per million tokens**.

The required lab uses a deliberately fictional price card:

| Category | Illustrative rate / 1M tokens |
|---|---:|
| Uncached input | $0.80 |
| Cached input | $0.20 |
| Output | $3.00 |

For the example `I=480`, `C=120`, `O=120`:

\[
\widehat C = \frac{360(0.80)+120(0.20)+120(3.00)}{1,000,000}
= \$0.000672.
\]

We use Python's `Decimal` type to avoid unwanted binary floating-point rounding in this calculation. The **price card is not a current product quote**. A real ledger must track provider, model revision, price effective date, currency, input/output modalities, caching rules, retry attempts, and any extra charges for storage or tools. Provider invoices and account-level usage reports remain authoritative; trace-derived estimates are useful for operations, not a replacement for accounting [4, 5].

### 5.1 What costs belong to a RAG answer?

A full RAG request can incur more than generation-token charges:

```text
Cost per answer = model generation + query embedding + retrieval service
                + reranking + storage + telemetry overhead + infrastructure
```

The lab only computes the **token component of the model calls**. It does not invent prices for database queries, CPU, data transfer, observability storage, or external retrieval tools. If a team wants an approximate cost-per-answer dashboard, the price model must explicitly identify which components are included, which are excluded, and which have unknown values. Per-request spending limits and longer-term cost allocation should be built on this same explicit accounting boundary.

---

## 6. Building the offline laboratory

The required repository uses Python's standard library only:

```text
career-forge-rag-m05-c02-lab/
├── README.md
├── run_lab.py
├── rag_observability/
│   ├── telemetry.py
│   └── demo.py
├── examples/
│   └── otel_sdk_demo.py    # Optional dependency
├── tests/
│   ├── test_telemetry.py
│   └── test_otel_sdk_optional.py
└── results/
    ├── summary.json
    ├── redacted_spans.json
    └── otel_sdk_in_memory.json
```

Run the required demonstration from the lab directory:

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

The optional `examples/otel_sdk_demo.py` imports `opentelemetry-sdk`. It was executed during authoring, but is **not required** for the dependency-free laboratory. It exports spans only to an **in-memory exporter** and never opens a network connection.

### 6.1 Understand the tracer's contract

The required `Recorder` creates spans with:

```python
with recorder.span("rag.request", attributes={"rag.stage": "request"}):
    with recorder.span("retrieval.search", attributes={"rag.stage": "retrieval"}):
        clock.advance(20)
    with recorder.span("model.call", attributes={"rag.stage": "generation"}) as model:
        clock.advance(80)
        model.usage = Usage(480, 120, 120)
```

The nested context manager records parent-child relationships and durations. The instrumentation is **OpenTelemetry-like teaching code**, not an implementation or replacement of the OpenTelemetry SDK. It does not implement network propagation, collectors, exporters, resource attributes, sampling or production authentication. The purpose is to make the data model inspectable before introducing a real vendor or SDK.

Notice the `clock.advance` calls. They are scripted, synthetic durations. The offline lab is **not a latency benchmark**. They make expected values independently testable and demonstrate how spans and summaries relate. In real code, elapsed time comes from the instrumentation library and real operations.

### 6.2 Eight scenarios, one diagnostic report

The fixture executes:

| Scenario | Synthetic behavior | Model-call usage |
|---|---|---|
| `healthy` | Normal search and generation | Reported |
| `slow_retrieval` | Search stage increases to 240 ms | Reported |
| `slow_model` | Generation stage increases to 400 ms | Reported |
| `provider_error` | Model call errors | Unknown |
| `no_evidence` | Search finds no evidence; answer abstains | No call |
| `denied` | Authorization blocks request | No call |
| `cache_hit` | Local cache bypasses provider | No call |
| `missing_usage` | Model returns, but usage metadata is absent | Unknown |

Run the script, then inspect `results/redacted_spans.json`. Find a `rag.request` root, inspect the child's `parent_span_id`, and verify that the model span has a usage record only where the fixture supplies one. You should be able to explain a slow request without seeing the user's question or the retrieved document.

### 6.3 Reproduced report

The tested fixture produces:

```json
{
  "request_count": 8,
  "error_count": 2,
  "error_rate": 0.25,
  "latency_p50_ms": 107.0,
  "latency_p95_ms": 432.0,
  "model_calls": 5,
  "model_calls_with_usage": 3,
  "model_calls_missing_usage": 2,
  "input_tokens_reported": 1440,
  "output_tokens_reported": 360,
  "cached_input_tokens_reported": 360,
  "known_cost_estimate_usd": "0.002016000",
  "total_cost_known": false
}
```

Because two model calls are missing usage, the report cannot present a defensible **total** model cost, even though it can sum a $0.002016 estimate for the three known calls. Both `error_rate` and percentiles are computed over only eight synthetic requests, making them demonstrations of metric computation, not operational baselines.

Consider a second question: should the `no_evidence` request count as an error? The demo returns it as a successful abstention, rather than a transport or execution failure. This is an intentional classification. The same response might be a *product-quality failure* if evaluation says evidence should have been available. Operational and quality taxonomies must remain distinct.

---

## 7. Upgrade path: actual OpenTelemetry Python spans

OpenTelemetry is a vendor-neutral instrumentation framework. Its Python SDK can emit spans with standard context propagation, processors and exporters. For a real service, prefer its supported instrumentation rather than extending the teaching recorder [1, 2].

The optional tested example uses an SDK-local `TracerProvider` and an `InMemorySpanExporter`:

```python
provider = TracerProvider()
exporter = InMemorySpanExporter()
provider.add_span_processor(SimpleSpanProcessor(exporter))
tracer = provider.get_tracer("career-forge.rag.m05.c02")

with tracer.start_as_current_span("rag.request"):
    with tracer.start_as_current_span("retrieval.search"):
        pass
    with tracer.start_as_current_span("model.call") as model:
        model.set_attribute("gen_ai.usage.input_tokens", 480)
        model.set_attribute("gen_ai.usage.output_tokens", 120)
```

This fragment omits imports and application-specific safety configuration; the complete implementation is under `examples/otel_sdk_demo.py`. It was executed with the installed OpenTelemetry SDK and verified that all three spans share a trace ID, that the child spans have the expected parent, and that generation usage attributes are exported.

**Important distinction:** the SDK does not infer these token numbers just because we set attributes. The example writes values from a fake provider-response fixture. For real inference you need provider-specific instrumentation or a response adapter that extracts usage correctly.

### 7.1 Semantic conventions are a compatibility contract

The OpenTelemetry GenAI semantic conventions document proposed attribute names such as `gen_ai.usage.input_tokens` and `gen_ai.usage.output_tokens` for usage tracking [3]. The exact convention set and stability level can change by version; record which conventions and instrumentation library you deployed. If your installed SDK or exporter uses another schema, implement an explicit mapping rather than claiming field names are universal across all providers.

Similarly, a LangSmith tracing integration may make it easier to inspect an LLM chain or agent run. The supplied transcript uses that workflow. The underlying engineering concepts remain the same: identify spans, correlate operations, track usage and costs, and avoid disclosing sensitive data [6]. You can integrate an agent tracer or OTel collector later without changing the reason a retrieval span exists.

### 7.2 Propagation across services

In a distributed deployment, an HTTP server can propagate trace context to a downstream retrieval service using W3C Trace Context headers, as supported by standard OTel propagators [2]. Do not write your own propagation parser for production. Do not accept trace IDs as authentication claims. Incoming trace context can be supplied by an untrusted caller, so authorization and identity must be checked independently.

When a job passes through a queue, record enough correlation to connect the enqueue event to the worker's own execution. Whether to use a remote parent or a trace link depends on the semantics of the workflow and the tracing system. A request that is retried three times should reveal the retry attempts without silently charging cost only once. The right hierarchy is the one that matches actual work, not the one that makes a dashboard look simpler.

---

## 8. Trace hygiene: observability without indiscriminate retention

This is a security requirement, not a cosmetic improvement. RAG systems may retrieve employee records, internal policies, contract terms, credentials embedded in documents, or otherwise sensitive text. Automatic SDK instrumentation may capture arguments, messages or provider payloads if configured to do so. The existence of a tracing platform does not make those fields safe to collect [7].

The offline exporter uses a **positive allowlist** of low-cardinality attribute keys. Attempts to add fields such as `prompt`, `authorization`, `rag.document_body` or `gen_ai.input.messages` are rejected by tests. The demonstration records operation categories and counts, not raw contents.

A production policy should define:

1. **Content collection:** Off by default for user inputs and retrieved passages; enable targeted sampling only with explicit authorization and sanitization.
2. **Stable identifiers:** Use scoped, non-sensitive correlation handles; do not store direct email addresses or customer names in metric labels.
3. **Attribute validation:** Reject unexpected fields and prohibit unrestricted serialized objects.
4. **Access:** Restrict who can inspect traces, especially traces that could contain sensitive model inputs.
5. **Retention and deletion:** Match operational need and legal requirements, and account for third-party exporters.
6. **Propagation and export:** Secure telemetry transport and exporter credentials independently of application credentials.

An allowlist of keys is only one defense. If a developer encodes confidential text inside an allowed string value, key validation alone may not catch it. Review value constraints and integration-specific data capture. The lab constrains values to short labels and counts, but is not a complete DLP system. OpenTelemetry's guidance emphasizes that applications must decide which data is sensitive in their own context [7].

---


> **Pause & retrieve:** Why do request p95 and average stage duration answer different questions?

## 9. Operational dashboards and alert contracts

> **Reading session 3/3 · ~15 min** — Operational dashboards and alert contracts. Focus on the examples and confirm the stated limitation before continuing.

A dashboard is useful when it answers an operational question and tells someone what to do next. A good first dashboard might show:

| Panel | Segmentation | Actionable interpretation |
|---|---|---|
| Request count and error rate | Safe route class, deployment version | Did a release increase transport or provider failures? |
| p50/p95 latency | Route, retrieval strategy, model alias | Which stage dominates slow responses? |
| Model calls per request | Route, version | Did a retry or planning loop increase call count? |
| Input/output token distribution | Model alias, feature | Did a prompt update inflate context or output size? |
| Missing usage rate | Provider adapter, deployment version | Are cost estimates less complete than before? |
| Known cost estimate | Price-card revision, model alias | What portion of spend can we explain? |
| Retrieval and answer evaluations | Dataset and release version | Did operational tuning harm quality? |

Suppose p95 rises after a deployment. Investigate with a comparison: same time window, traffic type and model, before and after the change. Search traces for the slow requests. If retrieval latency rose but model latency did not, investigate filters, index version and remote storage. If generation latency rose along with output tokens, inspect response-format requirements and output length. If usage metadata disappeared, troubleshoot instrumentation before interpreting any apparent reduction in cost.

Alert thresholds should initially be **hypotheses**, not copied from a tutorial. Choose them from service objectives and actual user experience. Measure over an appropriate traffic sample with clear missing-data treatment. For small samples, a single slow request can dominate a percentile; make the observation window explicit.

### 9.1 An incident mini-runbook

When a request is reported as slow or wrong:

1. Locate the request trace through a safe correlation ID.
2. Check the outcome classification: authorized, answered, abstained, failed, or timed out.
3. Compare span durations, taking overlapping operations into account.
4. Inspect retrieval result counts, index version and validated relevance signals.
5. Check how much context was assembled and whether a model call occurred.
6. Compare provider-reported usage with estimated usage, accounting for missing values.
7. Look for retries, cache hits, model-version changes and incomplete propagation.
8. Reproduce with a versioned evaluation case if the problem concerns answer quality.
9. Document a narrow hypothesis and run a controlled experiment before changing multiple parts of the system.

This keeps operational tracing connected to root-cause analysis rather than turning traces into a collection of screenshots.

---

## 10. Engineering decisions and trade-offs

### Decision A: Should we log prompts to debug quality?

**Default:** no. Start with safe metadata, document provenance identifiers and opt-in diagnostic workflows. Full prompts can help investigate failures, but they can also contain confidential material. If content capture is genuinely necessary, require scoped access, redaction, retention controls and clear data ownership. Do not assume a hosted tracer's default settings meet your requirements.

### Decision B: Should every request be fully traced?

In low-volume systems, always-on tracing may be affordable; at scale, telemetry itself has storage and processing costs. Sampling can reduce overhead, but a simple head-sampling policy can miss rare failures. Consider error-focused or tail-based sampling where supported, while remembering that production sampling affects metric interpretation. Critical cost and failure counters often need their own reliable aggregation rather than relying solely on sampled traces.

### Decision C: Are token estimates accurate enough for spending limits?

They can be useful for preflight bounds and rough capacity decisions, but do not replace provider usage reporting or invoice reconciliation. Some models expose cached, reasoning, or modality-specific usage fields; a plain `input + output` model is insufficient for detailed accounting. Missing usage is a completeness problem even when everything else appears healthy.

### Decision D: Should we instrument with a vendor SDK or OTel first?

Choose according to your environment and operating constraints. A framework-specific tracer may offer rich LLM and agent views. OpenTelemetry is widely applicable across services and can support vendor-neutral correlation. Many teams can use both, provided IDs, schemas, sampling and sensitive-data policies are coherent. Do not duplicate counting by combining totals from both systems without reconciling their boundaries.

---

## 11. Exercises

### Exercise 1 — Read a trace tree (Core)

Execute `python run_lab.py`, open `results/redacted_spans.json`, and select the `slow_retrieval` trace by its position in the scenario list. Identify the root span, retrieval span and model span. Calculate the request latency from the stage durations. Explain why subtracting child elapsed times from the parent is not a general production latency decomposition.

**Evidence:** one annotated trace tree, the computed duration, and two sentences explaining overlapping spans.

### Exercise 2 — Price without double-counting (Core)

Using the fictional price card, compute the cost of `480 input / 120 output / 120 cached input` by hand. Then compute the incorrect result you would get by adding cached input on top of input again. Explain which provider data you would need before presenting a real price to a customer.

**Evidence:** both calculations and a short reconciliation note.

### Exercise 3 — Missing telemetry (Core)

Compare `provider_error`, `cache_hit` and `missing_usage`. State which have **known zero model-call costs**, which have **unknown model-call costs**, and why treating the unknown cases as zero would make a dashboard misleading.

**Evidence:** table of three cases with usage status and interpretation.

### Exercise 4 — Privacy test (Core)

Attempt to append `prompt`, `authorization` and `rag.document_body` attributes to an exported span. Observe the validation behavior. Propose one more field that might appear harmless but could leak confidential information through its value. Explain how you would prevent that leak beyond key allowlisting.

**Evidence:** a failing test or exception output and an amended telemetry policy.

### Exercise 5 — Real SDK span tree (Recommended)

If `opentelemetry-sdk` is installed, execute:

```bash
python -m examples.otel_sdk_demo
```

Verify that one root and two child spans share a trace ID, and that the child `parent_span_id` fields match the root. Confirm the exporter stays in-memory and contains no raw prompt. **This demonstrates tracing with the real SDK, not a real RAG model execution.**

**Evidence:** redacted SDK export and a short note about limitations.

### Exercise 6 — Draft an operational gate (Core)

Propose a release gate covering at least request latency, error rate, missing-usage rate, sensitive-data leakage checks and one answer-quality metric. For each, define population, window, pass/fail evidence and rollback trigger. Explain why no single metric is sufficient.

**Evidence:** one-page release decision record and measurement plan.

---

## 12. Review questions and self-check

1. Why does `trace_id` not replace authorization or principal identity?
2. Why may the sum of child span durations exceed their parent's duration?
3. What distinguishes a known cache hit from a model call whose usage is missing?
4. If retrieval latency falls but MRR worsens, is that a successful release? What else must be checked?
5. What is the difference between an estimated token cost and an invoice?
6. Why is recording an entire prompt as a trace attribute risky even in a staging environment?
7. When would a metric histogram be more useful than inspecting a single trace?
8. Which evidence would demonstrate that the new tracer works **across** a worker boundary rather than only inside one process?

**Completion gate:** the student should demonstrate a parent–child trace, identify the slowest stage of a controlled scenario, calculate cost without cache double-counting, distinguish missing usage from zero usage, and produce an export that does not include private prompts or retrieved passages.

---

## 13. Production checklist

- [ ] Request, retrieval, context, model and citation boundaries have stable span names.
- [ ] Trace context is propagated appropriately across synchronous service calls; async jobs have explicit correlation.
- [ ] Latency is measured with a monotonic duration source and aggregated with stated percentile semantics.
- [ ] Error classification distinguishes denied, abstained, provider error and quality failure.
- [ ] Token usage is provider-reported where available; estimates and missing values are labeled.
- [ ] Cached-input subdivisions are not counted twice.
- [ ] All cost estimates reference a versioned price card and an explicit scope.
- [ ] Trace export excludes raw prompts, answers, retrieved text and authentication headers by default.
- [ ] Sampling, cardinality, retention and exporter access have owners and limits.
- [ ] Dashboards connect operational symptoms to reproducible quality evaluations.
- [ ] Real model adapter and distributed context propagation are verified before making production claims.

## 14. Source notes and reference map

**Supplied course source:** `Production-RAG.txt`, especially [2:13:50–2:19:23], [2:21:51–2:29:48], [4:04:36–4:16:05]. Its examples establish the training context for tracing, token budgets, latency and cost. The dependency-free recorder, price card, redaction contracts, test corpus and OpenTelemetry in-memory example were added editorially.

**External technical references (checked 2026-11-24):**

1. OpenTelemetry, [Python manual instrumentation](https://opentelemetry.io/docs/languages/python/instrumentation/). SDK/tracer/span concepts and instrumented operations.
2. OpenTelemetry, [Python context propagation](https://opentelemetry.io/docs/languages/python/propagation/). Distributed context and Trace Context headers.
3. OpenTelemetry, [Generative AI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-spans/). GenAI spans and usage conventions; review version stability before adopting a schema.
4. OpenAI, [Counting tokens](https://developers.openai.com/api/docs/guides/token-counting). Input/output usage interpretation and limitations of estimates.
5. OpenAI, [Reviewing API usage and costs](https://help.openai.com/en/articles/10478918-reviewing-api-usage-and-costs). Usage fields and provider accounting.
6. LangSmith, [Observability](https://www.langchain.com/langsmith/observability). A framework-aware observability platform similar to the tool demonstrated in the source.
7. OpenTelemetry, [Handling sensitive data](https://opentelemetry.io/docs/security/handling-sensitive-data/). Telemetry redaction and protection responsibilities.

**What has been verified:** 101 unit tests with the optional SDK installed, actual in-memory SDK span parentage, deterministic synthetic scenario exports, and no use of an external API. **What has not been verified:** performance against production traffic, actual provider billing, production collector/exporter behavior, live distributed trace propagation, or improved answer accuracy from instrumentation. These remain future integration and product acceptance tasks.

---

### Next chapter

**M05/C03 — Prompt Injection and Untrusted Retrieved Content.** Observability tells us what executed. The next chapter examines why retrieved instructions must not be allowed to control what the assistant does, even when a document appears relevant.
