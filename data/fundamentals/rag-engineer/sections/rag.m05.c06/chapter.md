---
id: rag.m05.c06
guide: production-rag
module: rag.m05
title: Capacity, Cost Controls and Release Readiness
subtitle: Turn operational signals into explicit, reversible release decisions
level: advanced
kind: operations
priority: core
estimated_read_minutes: 70
estimated_lab_minutes: 95
prerequisites:
- rag.m05.c02
- rag.m05.c05
recommended_background:
- rag.m03.c05
- rag.m05.c04
- rag.m04.c05
learning_objectives:
- Define release gates for quality, security, reliability, latency, budget, and rollback.
- Form a capacity hypothesis and interpret load metrics and sample-size constraints.
- Account for token spend, cache effects, and unknown usage without inventing zero costs.
- Run a reproducible go/no-go decision and plan staged deployment with rollback.
source_topics:
- RAG-17
- RAG-18
source_coverage: Deployment, tracing, latency, rate limiting and pricing comparisons appear in supplied transcript; quantitative
  gating, SLOs, staged rollout and rollback supplemented with primary references
verification_status: Core engineering references checked 2026-11-24; deterministic offline simulator and tests executed; real
  load not measured
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m05.c06/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m05.c06.zip
source_original_sha256: ffa4d8f7d75d55694eeb17f22aa91e20e8720b61ae6e96eedd650485111f41be
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m05.c06.md
---

# Capacity, Cost Controls and Release Readiness

> **Engineering question:** A candidate RAG deployment answers faster than the current service, but its token consumption is incompletely reported and one test exposes a document that the requesting user should not see. Should it ship? What would constitute sufficient evidence to change your answer?

The correct release decision is **NO_GO**. Better latency does not compensate for an authorization defect, and incomplete usage accounting makes a budget projection unreliable. Once the defect is fixed, the team still needs representative performance, regression, operational-readiness, and rollback evidence before exposing the change to real users.

This chapter closes the core *Production RAG Engineering* module. In `rag.m05.c01`, you separated ingestion, the query API, and storage boundaries. In `rag.m05.c02`, you instrumented traces, latency and cost. In `rag.m05.c03` and `rag.m05.c04`, you explored untrusted content and document authorization. In `rag.m05.c05`, you exercised deadlines, bounded retries, caches and recovery. Now we convert all that engineering work into a **defensible release decision**.

The companion lab is an offline, deterministic **discrete-event simulator** using the Python standard library. It exercises worker limits, waiting queues, scripted request durations, known/unknown token usage, fictional rates, staged-release gates and local rollback of an active revision pointer. These are teaching contracts; they are **not** HTTP benchmark results, live-model bills, or certification of a production deployment.

## 1. Learning objectives and required evidence

By the end of this chapter, you should be able to:

1. Define release gates for quality, security, reliability, latency, budget, and rollback.
2. Form a capacity hypothesis and interpret load metrics and sample-size constraints.
3. Account for token spend, cache effects, and unknown usage without inventing zero costs.
4. Run a reproducible go/no-go decision and plan staged deployment with rollback.

**Required assessment evidence:** a saved, reproducible JSON release report; all lab tests passing; an annotated comparison of at least three scenarios; a written release recommendation with a rollback trigger; and one proposal for a *real* load test that you would perform before serving production traffic.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Source orientation: transcript, verification and editorial expansion → Design real performance tests by their purpose | ~15 min |
| 2 | Cost contracts: observe, calculate, forecast, constrain → From local evidence to a staged rollout | ~15 min |
| 3 | Why release metrics can lie → References and further study | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Source orientation: transcript, verification and editorial expansion

> **Reading session 1/3 · ~15 min** — Source orientation: transcript, verification and editorial expansion. Focus on the examples and confirm the stated limitation before continuing.

The supplied `Production-RAG.txt` transcript teaches an API with caching, monitoring, rate limiting, health checks and automated deployment, especially around **[5:06:38–5:22:15]**, **[5:27:45–5:43:00]**, and **[5:48:58–6:05:52]**. It also discusses token/price/latency comparisons between long-context inference and retrieval around **[6:09:45–6:14:46]**. These segments provide the practical motivation for observing, testing and operating the pipeline, rather than stopping at a working local demo.

The source's price examples and recommendations about when long context is preferable are **scenario-specific demonstrations**, not timeless provider prices or universal thresholds. In particular, a fixed number of documents or tokens is not enough to choose an architecture: workload shape, update frequency, evidence quality, vendor pricing, latency distribution and operational constraints all matter.

This chapter **adds** formal service level indicators, error budgets, capacity modeling, release gates, unknown-cost handling and staged rollback mechanics. Those are editorial extensions informed by primary materials from [Google SRE: Service Level Objectives](https://sre.google/sre-book/service-level-objectives/), [Google SRE: Embracing Risk](https://sre.google/sre-book/embracing-risk/), [AWS Well-Architected: Monitor, Test and Improve Workload Performance](https://docs.aws.amazon.com/wellarchitected/latest/framework/perf05.html), [Grafana k6: Thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/) and [OpenTelemetry GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/). Do not attribute these detailed contracts to the transcript itself.

## 3. Define what “ready” means before testing

A release can be fast and unsafe, inexpensive and inaccurate, accurate and unavailable, or available and stale. A release-readiness decision therefore requires **independent dimensions**, not one blended score.

| Dimension | Example question | Evidence | Typical release blocker |
|---|---|---|---|
| Authorization | Can a principal read only authorized documents? | Tenant/ACL negative tests and audit trails | Any cross-tenant exposure |
| Evidence quality | Do responses have adequate, current support? | Versioned retrieval dataset, citation/grounding checks | Regression below agreed gate |
| Availability | Does the service complete requests within policy? | Request outcomes, timeout and error rates | Error budget or threshold exceeded |
| Latency | How long do successful *and failed* requests take? | p50/p95 and deadline-exceeded counts | Tail latency beyond contract |
| Capacity | Can the system absorb sustained and burst traffic? | Representative load tests, saturation, queue depth | Persistent queue growth or shedding |
| Cost | Is expected usage inside a justified budget? | Provider usage, price version, full cost estimate | Known budget breach or missing records |
| Operability | Can on-call detect problems and revert? | Dashboards, alerts, runbook, tested rollback | No ownership or recovery path |

**Critical safety conditions are non-compensating.** A low p95 cannot offset leaking restricted documents. Even a seemingly good grounding rate cannot excuse an invalid citation pointing to unauthorized context. Release gates must preserve this logic explicitly.

### 3.1 SLIs, SLOs and error budgets

An **SLI** is a measured indicator, such as the proportion of valid requests returning an acceptable outcome before a deadline. An **SLO** is a target for that indicator over a specified period. An **error budget** is the allowed amount of unreliability implied by the objective. An **SLA** is a separate external commitment; do not casually use it as a synonym for an internal SLO.

For an illustrative 99.5% availability SLO over 100,000 eligible requests:

\[
\text{allowed bad requests}=(1-0.995)\times100{,}000=500.
\]

That calculation is valid only after defining *eligible requests*, *good outcomes* and the evaluation period. Is a deliberately abstained answer good? It can be correct behavior when no evidence exists. Is an HTTP 200 containing unsupported claims good? Not necessarily. Track **operational success** and **answer quality** separately.

Never derive a statistically meaningful production error budget from 24 fabricated examples. The companion lab uses an illustrative **5% maximum scripted failure fraction**, a deliberately permissive teaching threshold, not a recommended SLO for real users.

Google SRE's [Service Level Objectives](https://sre.google/sre-book/service-level-objectives/) and [Embracing Risk](https://sre.google/sre-book/embracing-risk/) discuss why clear targets and budgets help balance release velocity against reliability.

### 3.2 Design the denominator before choosing the formula

Suppose 20 requests arrive: 16 answer, two time out, and two are rejected because capacity is exhausted. Reporting latency on **only 16 successes** may look favorable while the service is degrading. Report at least:

- Total arrivals, accepted calls, successful outcomes and rejected calls.
- Client-visible timeout and provider error counts.
- p50/p95 latency for the defined population; state whether rejects and failures were included.
- Service saturation, queue depth and worker utilization.
- Per-tenant outcomes and relevant cohorts.
- Missing or unclassified telemetry records.

A rate without a denominator is not actionable. A p95 without its measurement method and sample size may be misleading.

## 4. Capacity: the workload matters more than a single RPS number

### 4.1 Model the arrival pattern

A useful workload model describes **who** makes the requests, **when** they arrive, and **what each request does**. For RAG this means accounting for:

- Query-length distributions and expected output length.
- Number of retrieval queries, top-k, reranking window and embedding operations.
- Cache-hit ratio and whether cache entries remain authorized and current.
- Multi-tenant distribution, including one unusually active tenant.
- Ingestion/update traffic and contention with query-time operations.
- Provider rate and token quotas; request concurrency limits.
- Retries and fallback behavior during partial dependency failure.

Two deployments can receive 100 requests per second yet have radically different token costs, CPU usage and tail latency. For example, a narrow lookup that retrieves two short snippets is not equivalent to a multi-hop answer that reranks 50 chunks, calls a large model and produces a long response.

### 4.2 A first approximation, not a capacity guarantee

For an idealized system with **N** identical workers and average occupancy **S** seconds per request, an optimistic service-capacity approximation is:

\[
\mu\approx\frac{N}{S}\quad \text{requests per second}.
\]

With two workers and a mean processing occupancy of 0.15 seconds, the optimistic upper bound is approximately 13.3 requests/second *under that simplified assumption*. It ignores queue overhead, variations, upstream quotas, shared bottlenecks and correlation among requests. A practical service needs headroom, not a plan to operate permanently at its theoretical limit.

Little's Law relates average work in a **stable** system to arrival rate and mean time in the system:

\[
L=\lambda W.
\]

It is a helpful consistency check, not evidence that a service is stable. When arrivals persistently exceed service capacity, the queue grows until admission limits, timeouts or other backpressure mechanisms intervene. An unbounded queue can turn temporary overload into a prolonged incident.

### 4.3 The real choice is graceful shedding, not unlimited retries

Consider three options during overload:

1. Continue accepting work and keep adding requests to the queue.
2. Shed work quickly, with clear retry guidance where appropriate.
3. Degrade a noncritical feature *only if* the degraded result still meets authorization and evidence constraints.

The first choice often looks attractive until queue delay consumes every request deadline. In a multi-tenant system, reserve capacity or rate limits where necessary to keep one consumer from crowding out everyone else. Retries should be bounded and coordinated with load shedding; otherwise they amplify traffic, as explored in `rag.m05.c05`.

The lab uses fixed worker and waiting-slot limits. When its queue is full, it records `rejected` rather than pretending every request was serviced. This teaches an admission contract, **not** a distributed scheduler implementation.

## 5. Design real performance tests by their purpose

A performance test is useful only when its workload represents something you need to learn. A test that returns HTTP 200 for one query under low concurrency tells you very little about a real production RAG service.

| Test | Purpose | Example target evidence |
|---|---|---|
| Smoke | Verify integration and basic acceptance | Authentication, endpoints and representative query work |
| Normal load | Check expected sustained demand | Latency distribution, error rate and provider quotas |
| Spike/burst | Examine short-lived arrival surges | Queue behavior, load shedding, recovery time |
| Stress | Locate the capacity boundary | Point where p95/errors/saturation violate gates |
| Endurance/soak | Detect drift and leaks over time | Memory, queue length, connection pools, costs |
| Fault-injection | Validate behavior with a degraded dependency | Bounded retries, known failure modes and recoverability |

A well-designed test uses a **representative mix** of queries and tenants, not the same short prompt repeated. Document dataset/index versions, concurrency, arrival rates, response sizes, provider model, traffic proportions, duration, warm-up policy and infrastructure configuration. Include tests for updating the index while users are querying it.

See [AWS Well-Architected performance evaluation](https://docs.aws.amazon.com/wellarchitected/latest/framework/perf05-bp02.html) and [k6 threshold guidance](https://grafana.com/docs/k6/latest/using-k6/thresholds/) for the discipline of defining thresholds before testing. k6 can generate real HTTP traffic; **it is not executed in this chapter's offline lab**.

### 5.1 Load generators can become the bottleneck

Under load, instrument not only the RAG service but also the load generator. If the generator cannot sustain the configured arrival rate, apparent success could hide a measurement error. Client timeouts, connection-pool limits, warm-up behavior and retries need to be recorded as part of test provenance.

### 5.2 Avoid “average latency is low, so we're done”

A service whose average is 400 ms may still deliver a two-second wait to users in the slowest 5% of calls. Tail latency can become the product's actual experience. A high p95 is not always attributable to the LLM: queueing, upstream retrieval, a cold embedding model, index contention or an authorization service can be the bottleneck.

In `rag.m05.c02`, tracing made these stages visible. Release readiness asks whether the collected spans and aggregates **meet the predeclared operating thresholds**.


> **Pause & retrieve:** Why can strong p95 latency coexist with a NO_GO release?

## 6. Cost contracts: observe, calculate, forecast, constrain

> **Reading session 2/3 · ~15 min** — Cost contracts: observe, calculate, forecast, constrain. Focus on the examples and confirm the stated limitation before continuing.

RAG cost is not simply “input tokens × input price.” A practical budget has multiple components:

\[
C_{\mathrm{total}}=C_{\mathrm{LLM}}+C_{\mathrm{embedding}}+C_{\mathrm{retrieval}}+C_{\mathrm{storage}}+C_{\mathrm{compute}}+C_{\mathrm{observability}}+C_{\mathrm{network}}.
\]

Some costs are request-variable, some are periodic fixed charges, and some are driven by ingestion and reindexing rather than user queries. The lab focuses on an intentionally narrow, labeled subset: **LLM-token-equivalent usage at fictional rates, a per-started-request infrastructure allowance, and a fixed monthly amount**. It excludes real cloud billing and index-specific price structures.

### 6.1 Token cost with a cache-read category

If an API reports total input tokens **I**, cached input tokens **K** within that total, and output tokens **O**, and rates per million tokens are \(P_i\), \(P_k\), and \(P_o\), then an illustrative estimate is:

\[
C_{\mathrm{inference}}=\frac{(I-K)P_i+KP_k+OP_o}{10^6}.
\]

Do not charge cached input twice. Do not assume all providers expose usage and caching in the same form. Check the provider's actual billing fields and their semantics; the lab's schema intentionally fixes one interpretation. OpenTelemetry's [Generative AI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/) offer a useful instrumentation vocabulary, but do not replace provider invoices.

**Example with explicitly fictional rates:**

- Total input: 1,000 tokens, including 200 cache-read tokens.
- Output: 100 tokens.
- Uncached input rate: $2/million; cache-read rate: $0.50/million; output rate: $8/million.
- Additional per-started-request allowance: $0.0001.

\[
C=\frac{800(2)+200(0.5)+100(8)}{1{,}000{,}000}+0.0001
=\$0.0026.
\]

These are demonstration numbers, not a claim about the current price of any model. In a real application, persist the **provider, model/version, units and price-sheet version** with each estimate. Cache-read token counts can be a subset of a total; different provider responses may distinguish billed versus consumed tokens.

### 6.2 Unknown usage must remain unknown

A model call can time out after the provider has performed billable work. Some response paths may omit usage metadata. If you quietly interpret absent counts as zero, the report incorrectly presents an upper-bound cost as free. The lab uses `None` and records `unknown_usage_calls`. It will **not produce a complete monthly forecast** while usage is missing.

This is deliberately conservative. In production, you might reconcile late provider usage or invoices, establish a documented upper bound, or use an explicit *provisional* estimate. Do not label an incomplete figure “actual spend.”

### 6.3 The monthly estimate is a scenario, not a bill

For a stable *assumed* request mix and forecast volume \(V\):

\[
\widehat{C}_{month}=\overline{C}_{request}\cdot V+C_{fixed}.
\]

The average must include failed attempts, work performed after a client timeout, retries and other consumed resources when such data is available. Query mix can change; cached-input ratios can fall; a new model price may apply. Use ranges or scenario analysis rather than a single number when uncertainty is material.

In the lab, the fictional forecast is **25,000 requests/month plus $40 fixed charges**. With the synthetic baseline request mix, the model estimates **$111.00/month**. This is an arithmetic exercise, **not an observed cost**. The high-token candidate produces **$493.50/month** and breaches the illustrative **$200 budget**.

### 6.4 Budget enforcement belongs in the system

A release document should describe more than a dashboard:

- Per-tenant quotas and request admission control.
- Output-token and retrieved-context budgets for each request class.
- Max tool calls, reranking candidates, retries and provider attempts.
- Alerts for usage anomalies and unaccounted-for usage.
- Explicit behavior when a budget is exhausted: reject, delay, or offer a defined lower-cost mode.
- Guardrails against a cost optimization that exposes private cache entries or reduces evidence quality below the acceptable level.

A cheaper model is not automatically a cheaper product if it requires additional retries or decreases task-completion quality. Compare **cost per acceptable outcome**, not only cost per generated token.

## 7. Release gates: formulate the decision as a contract

Release readiness is an evidence-gathering process. A release report should be machine-readable and independently reviewable, but it must not give a false impression of production certainty.

The companion lab uses an illustrative gate configuration:

```json
{
  "min_samples": 20,
  "max_error_rate": 0.05,
  "max_p95_ms": 350,
  "monthly_budget_usd": "200",
  "min_mrr_at_3": 0.80
}
```

All thresholds are **teaching defaults**. They are not industry standards, and 24 synthetic requests cannot establish that real-world SLOs are satisfied. The `mrr_at_3` values are provided evaluation labels, not scores produced by a live retriever.

The assessment is a conjunction of independent requirements:

\[
\mathrm{eligible\ for\ staged\ validation} =
\mathrm{performance}\land\mathrm{quality}\land\mathrm{safety}\land\mathrm{cost}\land\mathrm{operability}.
\]

Fail-closed release gates in the lab include: authorization negatives tested; citation regressions tested; immutable index snapshot available; monitoring configured; rollback rehearsal completed; change approved; and evaluation dataset version pinned. Missing evidence produces `NO_GO`.

The positive status is deliberately called **`GO_FOR_STAGED_VALIDATION`**, not `PRODUCTION_CERTIFIED`. A script that runs locally can approve progressing to the *next validation step*, not certify a service it has never seen under real traffic.

### 7.1 Keep critical checks independent of aggregate score

Suppose a candidate improves MRR and p95 while leaking a restricted runbook in one case. The release is blocked. If the candidate meets latency and quality but the provider reports no token usage for one call, full budget readiness remains unresolved. If the candidate meets every metric but has no tested rollback, the team lacks a safe recovery path.

These should produce distinct, inspectable failure reasons. The report must not silently collapse them into one “quality score.”

## 8. Reproducing the companion lab

The required laboratory runs with **Python 3.10+ and standard-library modules only**. No external services, API keys, GPU, payment account or network access are needed.

```bash
cd career-forge-rag-m05-c06-lab
python -m unittest discover -s tests -v
python -m rag_release.demo --output results.json
```

The project contains:

```text
career-forge-rag-m05-c06-lab/
├── README.md
├── fixtures/
│   └── release_scenarios.json
├── rag_release/
│   ├── __init__.py
│   ├── core.py
│   └── demo.py
├── tests/
│   └── test_release.py
└── results.json
```

### 8.1 The experiment architecture

The offline simulator uses a list of **scripted arrivals**, a limited number of workers, a bounded waiting queue and scripted task occupancies. Requests beyond the queue limit are rejected, while accepted work is scheduled on the earliest available worker. A request that finishes beyond the deadline is marked `deadline_exceeded`; the simulation intentionally models the work as still consuming resources. This is one possible fault model, not a claim that real providers continue every timed-out call.

A `Price` object calculates estimated cost from a fictional price table. When any required usage component is missing, the cost becomes unknown, rather than an invented zero. `aggregate()` computes counts, nearest-rank p50/p95 on successful requests, an illustrative synthetic throughput and a forecast. `assess()` applies the release gates. `RevisionRegistry` demonstrates a local revision-pointer switch and rollback.

Importantly, `RevisionRegistry` does **not** implement a database transaction across providers, an API gateway rollout, or real distributed rollback. Its value is teaching the preconditions: an immutable previous snapshot, documented approval and health verification.

### 8.2 Results you should reproduce

The eight scripted scenarios each contain 24 requests. All percentage and latency values below are **from the simulated fixture**, not from external performance measurements.

| Scenario | p95 success (simulated) | Forecast with fictional rates | Gate |
|---|---:|---:|---|
| Baseline | 176 ms | $111.00/month | GO for staged validation |
| Candidate: safe | 141 ms | $111.00/month | GO for staged validation |
| Candidate: authorization regression | 136 ms | $111.00/month | NO_GO — safety |
| Candidate: missing usage | 141 ms | **Unknown** | NO_GO — accounting |
| Peak overload | 468 ms | $60.63/month* | NO_GO — errors + latency |
| Candidate: cost regression | 141 ms | $493.50/month | NO_GO — budget |
| Candidate: rollback unverified | 141 ms | $111.00/month | NO_GO — evidence |
| Candidate: retrieval regression | 141 ms | $111.00/month | NO_GO — quality |

\*The overload row's lower estimated spend is an artifact of **rejected requests not being processed**. It is not a successful optimization: the simulation rejects most requests. A cost-saving number stripped of the corresponding outcome rate is misleading. Also, all forecasts are extrapolations of scripted requests at a fixed assumed monthly volume.

The **candidate ACL regression** is particularly important: it appears faster than the safe candidate, but a single `authorized=False` scripted response blocks progression. The unknown-usage candidate has a similar fast p95, yet no complete cost projection. Both demonstrate why latency alone cannot govern release decisions.

### 8.3 Reproducing a local rollback

The demo creates two locally available snapshots, `index-v5` and `index-v6`, activates `index-v6` only with approval and health evidence, then restores `index-v5`. It records:

```json
{
  "switched_to": "index-v6",
  "rolled_back_to": "index-v5",
  "final_active": "index-v5",
  "history": ["index-v5", "index-v6", "index-v5"]
}
```

This exercise validates the local **decision and pointer-state contract**. It does not verify recovery time, cache purge, schema compatibility, data migrations, in-flight requests or cross-region replication. Each of those needs a separate production-like test.

## 9. From local evidence to a staged rollout

A safe rollout usually has multiple decision points, each with a documented owner:

1. **Before release:** pin artifacts; run unit, integration, authorization-negative, retrieval quality, citation, reliability and cost checks. Confirm the index snapshot and model/prompt versions.
2. **Staging:** test realistic workload and fault profiles against production-like infrastructure. Observe p95, saturation, errors, correct abstentions, ACL behavior and costs.
3. **Small canary:** serve a controlled fraction of permitted traffic with comparable cohorts and a monitored rollback path. Avoid mixing users between tenants or bypassing access checks for experiment convenience.
4. **Progressive expansion:** advance only while all critical gates remain green. Apply hold periods based on traffic and statistical uncertainty.
5. **Full rollout and follow-up:** continue monitoring, compare cohorts, review spending and quality slices, and document the decision.

A real rollback plan should specify what to revert: application image, prompt, model selector, index alias, embedding model or a combination. A rollback of code alone may fail when the new release changed the vector schema or deleted the previous index. Ensure migrations are reversible or provide a compatible forward-repair strategy.

### 9.1 Example stop conditions

- Any confirmed cross-tenant evidence exposure → immediate stop and incident response.
- Any reproducible critical groundedness/citation regression → stop, investigate and decide whether the cohort is safe.
- Rising p95 with increasing queue depth → pause, reduce traffic or roll back according to runbook.
- Provider usage stops reporting while requests continue → hold a budget-sensitive release until accounting is reconciled.
- Canary and baseline are not comparable because of a different traffic mix → treat the comparison as inconclusive, not success.

Use an explicit owner, escalation route and a timeline for each stop condition. Alerting without the ability to act is observability without operability.


> **Pause & retrieve:** How should unknown provider cost change an automated release decision?

## 10. Why release metrics can lie

> **Reading session 3/3 · ~15 min** — Why release metrics can lie. Focus on the examples and confirm the stated limitation before continuing.

### 10.1 Survivorship bias in latency

The lab's `p95_success_ms` deliberately uses *successful* requests. In the `peak_overload` scenario many requests are rejected; the low cost estimate and any success-only latency metric are not sufficient. Always inspect outcome counts and rejected traffic alongside p95.

### 10.2 Synthetic success does not equal real confidence

A deterministic simulator is valuable because it makes policies and boundary conditions reproducible. It cannot model provider rate limiting, connection pools, CPU scheduling, variable input sizes, garbage collection, network congestion, retries across services, cache stampedes, index updates or real LLM generation. The correct next step is a carefully instrumented test against a **representative deployment**.

### 10.3 Aggregate quality hides dangerous slices

A retrieval metric can increase overall while performance for a specific tenant, language, document type or critical procedure decreases. Report major slices and a small set of high-risk, curated examples, including long-context queries, documents with changed permissions and multi-document questions.

### 10.4 Prices and token counters change

A token count is not always a billed quantity, and prices can vary by vendor, model, region, contract, caching tier and date. The lab uses a synthetic price version to keep arithmetic reproducible; production code must read a controlled, updated price source and reconcile actual invoices.

### 10.5 A reversible deployment is more than a Git revert

Reverting an application binary is one operation. Restoring a compatible index, cache keys, ACL rules and outstanding jobs is a broader system operation. The artifact manifest must show which versions belong together.

## 11. A release artifact you can audit

A practical release record should include:

| Field | Example | Why it matters |
|---|---|---|
| Application image | Immutable digest | Avoid accidental source drift |
| Retriever and encoder | Version/dimension/checksum | Prevent vector compatibility errors |
| Index snapshot | `index-v6` plus source revision | Match retrieved context to its source |
| Prompt and model | Exact versions | Explain output behavior and price |
| Evaluation | Dataset hash, metric definitions, cohorts | Repeat comparison without leakage |
| Load test | Generator config, duration, arrival mix, hardware | Reproduce performance evidence |
| Price configuration | Provider/version/currency/units | Interpret estimates |
| Security | Identity/ACL tests, audit result | Prevent release of restricted context |
| Rollback | Previous snapshot, tested steps, owner | Recover safely |
| Final decision | GO/NO_GO, reasons and approver | Support accountability |

**Never** include raw user secrets, private document bodies or sensitive prompt content in unrestricted release artifacts. Prefer IDs, counts, hashes and access-controlled references. The recorded evidence should be sufficient to investigate without copying confidential data into a widely shared pipeline log.

## 12. Engineering decision record: release candidate 6

**Context.** A new retrieval prompt and scheduling configuration reduces the simulated p95 from 176 ms to 136 ms. The MRR label improves. One authorization-negative fixture, however, marks an exposed document as unauthorized.

**Options.** (A) Promote because p95 improved, (B) allow limited canary and watch for leaks, or (C) block and repair before real-user validation.

**Decision.** **C: NO_GO.** A known access violation is not an acceptable canary experiment. Repair the issue, rerun negative tests and quality regressions, then repeat real performance validation and rollback rehearsal. The 136 ms figure is scripted and cannot justify an exception.

**Consequences.** Release velocity slows. The team retains a testable boundary and avoids normalizing privacy violations as an acceptable operational trade-off.

**Revisit.** Only after the safety regression is resolved, telemetry is complete and all other gates pass.

This is what evidence-based release engineering looks like: an explicit decision, not optimism justified by a faster demo.

## 13. Exercises and assessment

### Exercise A — Capacity hypothesis (core)

Using the provided workload fixtures, double the arrival frequency by reducing the interval between requests. Change worker count and waiting slots independently, keeping the request set the same. Report accepted, rejected and timeout counts, p95 on successes, and the simulated throughput. **Explain why those results cannot be used as live RPS benchmarks.**

*Acceptance evidence:* a diff of the fixture, two JSON outputs and a paragraph identifying queue effects and selection bias.

### Exercise B — Token accounting (core)

Take the baseline and change the cached input token fraction. Compare its forecast with the same overall input count, then remove output-token usage from a single request. Explain why the first change is arithmetic while the second must invalidate the full estimate.

*Acceptance evidence:* computation and a `NO_GO` decision for incomplete usage, without silently converting unknown usage to zero.

### Exercise C — Fail-closed gates (core)

Add one denied-document exposure, one missing rollback artifact, and one quality-regression case as separate experiments. Verify that each is independently sufficient to block rollout, regardless of p95 or price.

*Acceptance evidence:* three distinct failure reasons in the generated report.

### Exercise D — Real deployment plan (core)

Design a performance experiment for the RAG service from `rag.m05.c01`: include an arrival-rate ramp, tenant mix, prompt sizes, retriever freshness, top-k, load generation, provider quota monitoring, p95 and error gates, plus rollback instructions. Use [k6 thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/) as one primary reference. You may describe the plan without invoking a hosted API.

*Acceptance evidence:* repeatable test plan with threshold definitions, data-handling controls and expected stop signals.

### Exercise E — Optional rollback integration

Replace the local `RevisionRegistry` with a staging-only implementation that switches a service configuration alias and demonstrates rollback using an actual index snapshot. **Do not claim production readiness until it is observed under concurrent requests, failures and data updates.**

*Acceptance evidence:* controlled activation, health confirmation, observed rollback, documented time to recover and handling of incompatible schemas.

## 14. Knowledge checks

1. A release improves p95 but has missing usage on 1 of 24 calls. Can you claim a complete monthly spend forecast? **No.** The sample lacks necessary accounting; provide a bounded estimate only if a justified bound exists.
2. A system rejects 80% of traffic and therefore reports low spend. Is it cost-efficient? **Not on that evidence.** Evaluate acceptable outcomes and the rejected fraction.
3. A document was deleted from the index but still exists in a cache. Is reverting the application enough? **Not necessarily.** Cache revocation, index compatibility and authorization require explicit treatment.
4. When can a release script return `GO_FOR_STAGED_VALIDATION`? **When its scoped gates pass**, with the understanding that representative real-world evidence still must be gathered.
5. Does a 24-request deterministic run demonstrate a 99.9% availability SLO? **No.** It demonstrates that a policy and simulator produced particular outcomes under a scripted fixture.
6. If MRR improves while one critical query loses the only valid safety procedure, should the release proceed automatically? **No.** Critical slices and domain-specific gates may override aggregates.
7. Why does a fixed input-token price assumption require versioning? **Because provider prices, model and billing semantics can change**, making old calculations non-reproducible.
8. Why is rollback of a RAG index more complex than reverting source code? **The index, embeddings, source revisions and authorization metadata must stay compatible.**

## 15. Module 05 exit gate

You can now close the core Production RAG Engineering module when you can show all of the following:

- A service architecture with explicit index/worker/query boundaries (`rag.m05.c01`).
- Redacted, correlated latency and token/cost instrumentation (`rag.m05.c02`).
- Trust-boundary and untrusted-document negative tests (`rag.m05.c03`).
- Access-control denial and revocation behavior (`rag.m05.c04`).
- Tested degradation, retry, cache and idempotency contracts (`rag.m05.c05`).
- A reproducible **NO_GO or staged-validation GO** supported by a pinned experiment and rollback plan (this chapter).

The module lab is a **Production Readiness Exercise**, not a claim that the local examples collectively form a deployment-ready application. A real system requires end-to-end integration testing, an identity provider, a supported storage backend, a model provider, load testing, owner-approved release gates and an incident/recovery plan.

## 16. References and further study

**Supplied course source (S3):**

- `Production-RAG.txt`, portions around **[5:06:38–5:22:15]** (health and rate limiting), **[5:27:45–5:43:00]** (testing and operational checks), **[5:48:58–6:05:52]** (deployment), **[6:09:45–6:14:46]** (illustrative cost and context comparisons). The transcript establishes themes; the thresholds and gates in this chapter are original teaching additions.

**Primary technical references (S1):**

- Google, [Site Reliability Engineering — Service Level Objectives](https://sre.google/sre-book/service-level-objectives/).
- Google, [Site Reliability Engineering — Embracing Risk](https://sre.google/sre-book/embracing-risk/).
- Google, [Site Reliability Engineering — Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/).
- AWS, [Well-Architected — Monitor, Test and Improve Workload Performance](https://docs.aws.amazon.com/wellarchitected/latest/framework/perf05.html).
- AWS, [Well-Architected — Evaluate Your Workload Performance](https://docs.aws.amazon.com/wellarchitected/latest/framework/perf05-bp02.html).
- Grafana, [k6 Thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/).
- OpenTelemetry, [Semantic Conventions for Generative AI Systems](https://opentelemetry.io/docs/specs/semconv/gen-ai/).

**Original educational implementation (S4):** `rag_release/core.py`, scripted fixtures, tests, local report and revision-pointer model. Fictional billing rates and scripted timing are intentionally labeled throughout.

---

**Next:** Module 06 — *Specialized RAG Architectures*, Chapter 01: **Parent–Child Retrieval and Late Chunking**. The core engineering modules have established the baseline against which added architectural complexity must be justified.
