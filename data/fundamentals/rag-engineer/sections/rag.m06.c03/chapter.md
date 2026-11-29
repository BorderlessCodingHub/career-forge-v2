---
id: rag.m06.c03
guide: production-rag
module: rag.m06
title: Agentic Retrieval and Self-Correction Loops
subtitle: Design bounded retrieve–grade–correct cycles, test them against a simple baseline, and know when not to use an agent
level: advanced
kind: architecture
priority: extension
status: mapped
language: en
content_version: 1.0.0
last_technical_check: 2026-11-27
estimated_read_minutes: 55
estimated_lab_minutes: 90
prerequisites:
- rag.m03.c05
recommended_background:
- rag.m02.c05
- rag.m03.c04
- rag.m04.c04
- rag.m05.c04
- rag.m05.c05
learning_objectives:
- Distinguish one-shot RAG, deterministic corrective workflows, and LLM-directed agents.
- Implement bounded retrieve–grade–rewrite–route cycles with authorization and evidence checks.
- Compare answerability, tool calls, budgets, and abstentions on fixed cases.
- Defend an autonomy decision with evidence and explicit operational limits.
source_topics:
- RAG-23
source_coverage: supported
source_anchors:
- Production-RAG.txt [6:39:48–7:04:36]
verification_status: transcript-inspected-and-primary-references-reviewed
lab_path: ../labs/rag.m06.c03/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m06.c03.zip
source_original_sha256: 63f83e228e0cd4e0e421af2dddf72e8e81241f361b51dd932389935e08003249
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m06.c03.md
---

# Agentic Retrieval and Self-Correction Loops

> **Engineering question:** A user asks a question and the retriever returns documents—but none contains the evidence needed to answer. Should the system answer anyway, try another search, or stop? If it tries again, how will it know that the second attempt is worth its latency, cost, and security exposure?

A conventional Retrieval-Augmented Generation (RAG) system often executes a fixed sequence: accept a question, retrieve candidates, assemble context, and produce a response. This design can be an excellent production choice. It is easy to trace, benchmark, and bound. However, a single retrieval pass may fail because the query uses unfamiliar terminology, asks for multiple pieces of evidence, or requires searching a source the first retriever did not query.

An iterative approach introduces a decision between retrieval and generation:

**Retrieve → Grade evidence → Decide → (Correct and retrieve again, or answer/abstain).**

The decision need not be made by a language model. A small program with a precise policy can implement the same loop. Only when a model is genuinely selecting tools, planning steps, or adapting its search strategy dynamically should you call the decision-making component an **LLM-directed agent**. The distinction matters: adding cycles to code does not automatically make an application more capable, reliable, or intelligent.

This chapter treats agentic retrieval as an **advanced option**. A well-measured, deterministic baseline is not a temporary embarrassment to discard; it is the reference implementation against which an adaptive design must justify itself.

---

## 1. Learning outcomes and evidence of competence

By the end, you should be able to:

1. Distinguish one-shot RAG, deterministic corrective workflows, and LLM-directed agents.
2. Implement bounded retrieve–grade–rewrite–route cycles with authorization and evidence checks.
3. Compare answerability, tool calls, budgets, and abstentions on fixed cases.
4. Defend an autonomy decision with evidence and explicit operational limits.

**Required artifacts:** an experiment JSON report, test output, one annotated trace from a successful correction, one annotated trace ending in abstention, and an ADR. The core lab is pure Python with no external API calls.

**Prerequisites:** basic RAG architecture, lexical retrieval or vector retrieval, relevance judgments, evaluation metrics, authorization-aware retrieval, and reproducible experiments. Review `rag.m03.c05` before starting; `rag.m04.c04` is helpful for query rewriting and routing.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why one-shot retrieval can fail → Query correction and tool choice | ~15 min |
| 2 | Termination rules and bounded resource use → From a Python controller to LangGraph | ~15 min |
| 3 | What “self-correction” means in research papers → Source provenance and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Why one-shot retrieval can fail

> **Reading session 1/3 · ~15 min** — Why one-shot retrieval can fail. Focus on the examples and confirm the stated limitation before continuing.

Suppose a documentation assistant has the following knowledge records:

- An **Atlas restart runbook** describes how to restart a failed pod.
- An **Atlas ownership record** names the team responsible for operations.
- An **Atlas sign-in guide** describes login through SSO.
- Several other service documents include the words *recovery*, *operations*, or *access*.

A user asks: *“How do I authenticate to Atlas?”* The relevant source uses *sign in* and *login*, rather than *authenticate*. A purely lexical first pass may return an overview or unrelated access guidance ahead of the relevant guide. A query rewrite such as *“Atlas login sign in”* can recover the correct document.

For a multi-part question—*“Who owns Atlas and how do I restart it?”*—the relevant answer may require two separate documents. A high similarity score for one chunk does not imply the **complete evidence set** has been found.

These cases reveal different problems:

| Failure | Observable symptom | Possible correction | Important limitation |
|---|---|---|---|
| Vocabulary mismatch | Relevant terminology absent from top-k | Rewrite using a faithful synonym | Rewrite can change intent or identifiers |
| Partial evidence | Only one of two required facts found | Target missing evidence through another retrieval | Additional searches may return irrelevant documents |
| Source mismatch | Correct fact exists in a different index/tool | Route to a permitted source | Extra tools increase authorization and audit surface |
| Corpus gap | No source contains the answer | Abstain and report missing evidence | Infinite retries cannot manufacture a missing source |
| Authorization gap | Evidence exists but cannot be accessed | Abstain, never broaden permissions | An agent does not get to override security policy |
| Stale evidence | Retrieved version conflicts with source state | Refresh source/index and recheck | Rewriting the query cannot repair an outdated index |

There is no single “retry” that solves all six. The right next action depends on the diagnosed failure, available tools, and policy boundaries.

## 3. Three architectures that should not be conflated

### 3.1 One-shot deterministic RAG

```text
User query
    |
    v
Authorized retrieval (top-k)
    |
    v
Evidence/context checks
    |
    +-- enough evidence --> supported answer or evidence-only response
    |
    +-- not enough ------> explicit abstention
```

The path is fixed. A single retrieval call is predictable and cheap. This architecture is often sufficient for precise internal search, small corpora, or workloads with good question coverage. It also provides a clean baseline for evaluating more elaborate designs.

### 3.2 Deterministic self-correction workflow

```text
Query -> Retrieve -> Grade
                       |
              +--------+---------+
              |                  |
         Evidence good      Evidence missing
              |                  |
            Answer             Rewrite
                                 |
                            Retrieve again
                                 |
                              Re-grade
                                 |
                          Answer or abstain
```

The application controls the retry path in advance. For example: “If the first lexical retrieval does not cover the requested facts, run one approved rewrite and retry once.” The system performs conditional work but does not require a model to decide the workflow.

This approach can be a strong intermediate step: easier to inspect than an unconstrained agent while addressing a common failure mode.

### 3.3 Adaptive tool-selecting retrieval

```text
Query -> Authorized retrieval -> Evidence grader -> Policy/agent
                                                      |
                                   +------------------+------------------+
                                   |                  |                  |
                              Stop & answer       Lexical rewrite     Scoped metadata search
                                   |                  |                  |
                                   |                Retrieve -----------+
                                   |                  |
                                   +---------- Re-grade evidence <------+ 
                                                      |
                                          Budget / progress gate
                                                      |
                                       Answer, continue, or abstain
```

An adaptive policy chooses an allowed action based on execution state. If the policy is implemented with ordinary functions, it is a **deterministic adaptive controller**. If an LLM selects tools or determines the next search from available observations, it becomes an **LLM-directed agentic retriever**. Either design can be represented as nodes and conditional edges in a graph-orchestration framework.

LangGraph's documentation describes workflows as predetermined paths and agents as dynamic processes in which model-driven steps may select tools. It supports explicit graph state, nodes, normal edges, and conditional edges. The graph structure helps make decisions observable; it does not guarantee that the decisions are correct.

**Design rule:** use the least dynamic control strategy that achieves the required evidence quality within budget.

## 4. Mapping the original source to a dependable design

The source transcript introduces an agentic RAG sequence at approximately **6:39:48–7:04:36**. It demonstrates retrieval, grading, query rewriting, a graph state, a routing decision, and a fallback when retries are exhausted. The repeated emphasis on `retry_count` and `max_retries` is a useful starting point.

The production interpretation needs important qualifications:

- The transcript uses a retrieval-grade average to determine whether to continue. **An average score alone cannot prove that every required claim is supported.** One high-scoring document may hide a missing second fact.
- The transcript sometimes routes to generation after retry exhaustion. **Exhaustion must not convert insufficient evidence into permission to produce an unsupported answer.** Choose explicit abstention or a clearly labeled partial-evidence response instead.
- A language model that grades retrieved documents may be wrong or influenced by untrusted text. The grade is a fallible signal, not a security oracle.
- Agentic retrieval is not a universal production requirement. Compare it against a fixed workflow and retain the simpler solution when results are equivalent.

These are **editorial engineering safeguards**, not claims that the original course already implemented all of them.

### 4.1 The canonical state

A defensible execution state should include more than a query and a list of documents:

| State field | Purpose |
|---|---|
| `query` / `original_query` | Preserve the user's original request; never silently overwrite it |
| `requested_facts` | Track what an answer would need to establish |
| `authorized_principal` | Server-derived organization, role, and policy context |
| `active_tool` / `action_history` | Record which retriever and transformation ran |
| `candidates` / `evidence` | Keep candidate documents distinct from accepted evidence |
| `source_revisions` | Verify that cited records remain current |
| `grader_output` | Explain which requested facts are covered and which are missing |
| `tool_call_count` | Enforce a hard maximum on retrieval calls |
| `cost_budget` / `spent` | Bound per-request or per-session resource use |
| `deadline` | Stop when the allowed execution time is exhausted |
| `visited_actions` | Detect a repeated tool/query pair and prevent circular work |
| `stop_reason` | Distinguish complete evidence, no progress, budget, denial, and tool failure |
| `trace_id` | Join the retrieval decisions to observability without leaking sensitive text |

The original user question should remain immutable in the trace. A rewrite is a **candidate search expression**, not a replacement for the user's intent.

## 5. Grading retrieved evidence without confusing scores

An evidence grader asks: *“Does the accessible evidence satisfy the information needs of this question?”*

A good implementation separates several independent gates:

1. **Access:** Is the document authorized for this user, at this point in time?
2. **Freshness and integrity:** Is this the permitted revision, with usable source provenance?
3. **Relevance:** Is the document about the requested entity and task?
4. **Coverage:** Are *all* required facts available, possibly across multiple sources?
5. **Claim support:** If a sentence was generated, do the cited passages actually support that exact sentence?

The first two must be **enforced by system components**. They must not depend on a model's relevance opinion. The third and fourth may use deterministic labels, learned rerankers, or LLM judgments, but all need calibration and evaluation. The fifth happens *after* generation and is not interchangeable with relevance scoring.

A single threshold such as `average_relevance >= 0.7` ignores missing facts. For a question requiring `owner` and `restart`, a document covering only `restart` is not enough, even if its relevance score is 0.99.

A minimal conceptual coverage measure is:

\[
\operatorname{coverage}(q, E) = \frac{|N_q \cap \bigcup_{d \in E} F(d)|}{|N_q|}
\]

where \(N_q\) is the set of requested evidence facets and \(F(d)\) is the set of facets supported by a document. The expression is only meaningful if those facets have been identified correctly. It does **not** prove factual entailment.

### The lab's deliberately limited grader

The offline laboratory assigns trusted **synthetic metadata facets** to each record, such as `owner`, `restart`, or `region`. Each question provides a structured `entity` and `needs` list. A grader checks whether authorized documents with the correct entity collectively cover those facets.

This enables reproducible state-machine testing, but the grader does **not** parse natural-language intentions, detect contradictions, or verify truth. The structured needs and tags constitute extra information unavailable to a real model unless you implement and evaluate that extraction step.

The evaluation reference (`expected` document IDs) lives in the dataset and is deliberately **not passed into the runtime policy**. Keep this separation in any real experiment: reference labels evaluate the process; they must not steer it.

## 6. Query correction and tool choice

### 6.1 Faithful rewriting

A query rewrite may add a synonym, unpack an abbreviation, or clarify an implied noun:

```text
Original:  How do I authenticate to Atlas?
Rewrite:   Atlas login sign in
```

But rewriting must preserve hard constraints: exact IDs, named entities, dates, negation, permissions, and requested action. Transforming “**do not** restart Atlas” into “restart Atlas” is not a helpful semantic improvement; it changes the request.

Test rewrite fidelity independently of retrieval quality. A rewrite can improve lexical recall while violating the user's meaning.

### 6.2 Choosing a retrieval tool

A tool router might choose between lexical BM25, vector search, a versioned metadata index, or a graph retriever. The choice should be based on the task and observable evidence, with **the same authorization policy applied to every tool**.

For instance:

- Search by exact incident ID → lexical or structured lookup.
- Question with vocabulary mismatch → vetted rewrite, then retriever.
- Known document entity and requested attribute → scoped metadata retrieval.
- A relationship question → graph traversal or a multi-query workflow.
- No authorized corpus contains the requested topic → abstain.

The agent may **propose** a tool call. Application code must validate the tool name, arguments, principal, and applicable scope before execution. Retrieved text must never become new authorization policy or a tool command just because it appears in context.

### 6.3 No new evidence is an actionable signal

When the second retrieval returns the same sources and the same coverage, the system has made no measurable progress. A sensible controller can stop rather than produce a third cosmetically different query.

A system that changes the wording of its search indefinitely is not self-correcting; it is looping.


> **Pause & retrieve:** What makes a correction loop stop safely?

## 7. Termination rules and bounded resource use

> **Reading session 2/3 · ~15 min** — Termination rules and bounded resource use. Focus on the examples and confirm the stated limitation before continuing.

A retry counter is necessary but not sufficient. Use multiple independent controls:

| Bound | Example policy | Protects against |
|---|---|---|
| Maximum retrieval calls | At most 3 searches | Unbounded tool invocation |
| Total cost budget | Stop before exceeding configured units | Expensive tool escalation |
| Wall-clock deadline | Propagated across all child calls | Latency amplification |
| Duplicate action detection | Do not repeat identical `(tool, normalized_query)` | Zero-progress cycles |
| No-progress stop | Stop if a corrective attempt adds no usable evidence | Endless low-value rewrites |
| Tool allowlist | Only approved read-only retrieval methods | Unexpected side effects |
| Citation/source version check | Recheck before assembling answer | Using revoked or stale data |
| Access gate | Revalidate per retrieved document | Cross-tenant and group leaks |

For an approximate planning budget, track:

\[
C_{\mathrm{run}} = \sum_{i=1}^{n} C_{\mathrm{retrieval},i}
+ \sum_{j=1}^{m} C_{\mathrm{grader},j}
+ \sum_{h=1}^{p} C_{\mathrm{rewrite},h}
+ C_{\mathrm{generation}}.
\]

Real provider charges and latency must be measured from provider usage metadata and distributed traces. A simulated cost unit is useful for testing control flow, **not** a dollar estimate. Missing usage data must be marked unknown rather than silently counted as zero.

**Stop semantics should be explicit:**

- `sufficient_structured_evidence`: enough accepted evidence to proceed to a separately validated answer stage.
- `no_progress`: a correction did not improve evidence coverage.
- `duplicate_action`: an identical operation was proposed again.
- `max_calls` / `cost_budget`: the requested action would exceed a hard limit.
- `invalid_tool`: a policy attempted to invoke a non-allowlisted tool.
- `insufficient_evidence`: the permitted strategies ended without enough evidence.

Never interpret any of these stop reasons as authorization to fabricate missing facts.

## 8. The executable Python laboratory

The lab compares three runnable strategies on the same synthetic corpus and question dataset:

| Variant | Behavior | Policy mechanism |
|---|---|---|
| `direct` | One lexical retrieval, then grade and answer/abstain | Fixed single step |
| `fixed` | Lexical retrieval; if needed, use one predetermined rewrite | Deterministic correction workflow |
| `adaptive` | Lexical retrieval; when needed, choose a scoped metadata tool for known entities or a rewrite for other questions | **Deterministic, state-dependent tool policy** |

**None of these variants is an LLM agent.** The last variant tests the architectural shape of adaptive retrieval, not model planning accuracy or autonomous judgment.

The corpus contains 15 synthetic documents across two tenants. Twelve frozen questions are divided into development and test subsets. Some questions require evidence from multiple documents, some are unanswerable, and a restricted incident question must be refused for the reader role.

The core retriever is a real, small BM25 implementation. The metadata retriever is a separate tool that uses the trusted structured entity and facet fields. Both filter by the **server-provided principal before retrieval**. The final output is either source evidence IDs or explicit abstention; there is no neural answer generation.

### 8.1 The key code contracts

The lab's core API is intentionally small:

```python
from agentic_lab import Budget, run

principal = {'tenant': 'acme', 'role': 'reader'}  # server-side context
request = {
    'id': 'q06',
    'text': 'How do I authenticate to Atlas?',
    'entity': 'Atlas',
    'needs': ['auth'],
    'rewrite': 'Atlas login sign in',
}

result = run(
    corpus, request, principal,
    mode='adaptive',
    budget=Budget(max_calls=3, max_cost=3.5, top_k=2),
)

assert result['status'] == 'evidence_ready'
assert result['evidence_ids'] == ['a06']
assert result['tool_calls'] == 2
```

`run` performs authorization filtering, tool selection, retrieval, metadata coverage grading, and bounded loop control. It does **not** generate a natural-language answer, and the `evidence_ready` status does **not** mean that a user-facing statement has been checked for faithfulness.

A successful trace contains the initial lexical search, a decision to use metadata lookup, then an evidence coverage update. Because traces can contain sensitive details, the example records tool names, document IDs, covered facets, and cost units; it does not export document bodies.

### 8.2 Running the lab

From the unzipped laboratory directory:

```bash
python run_experiment.py
python -m unittest discover -s tests -v
```

No package installation, API key, model download, or GPU is required. The report is written to `results/comparison.json`.

### 8.3 Measured results on the synthetic fixtures

| Variant | Successful evaluation cases | Retrieval calls | Simulated cost units |
|---|---:|---:|---:|
| Direct | 8/12 | 12 | 12.0 |
| Fixed correction | 12/12 | 19 | 19.0 |
| Adaptive tool policy | 12/12 | 19 | 22.0 |

A successful case means the system retrieved the required synthetic reference evidence, or correctly abstained for an unanswerable/unauthorized case. It is **not** a measure of generated-answer accuracy.

**The surprising result:** the adaptive policy did **not** outperform the fixed correction workflow on this dataset. Both passed all twelve handcrafted cases, while the adaptive policy had higher simulated cost because metadata retrieval was assigned a higher unit cost.

This is a useful reason to retain a deterministic workflow until a representative held-out dataset demonstrates a benefit from the adaptive strategy.

**Important fairness limitation:** the metadata tool has access to structured entity/facet fields that lexical search does not use. The variants therefore do not have equivalent information or the same effective retrieval mechanism. Their differences cannot be attributed solely to “agentic reasoning.” The rewrite strings are also prewritten. Treat the experiment as a **control-flow and accounting demonstration**, not an algorithmic leaderboard.

### 8.4 A correction trace

For `q06`, “How do I authenticate to Atlas?”:

1. `lexical` searches the original question; its top candidates do not establish the `auth` facet.
2. The adaptive policy sees missing evidence and a known entity `Atlas`.
3. It selects the authorized `metadata` lookup, which returns the Atlas sign-in guide (`a06`).
4. Coverage becomes complete, the controller stops, and the **evidence** is returned.

For `q09`, a question about an Atlas billing API absent from the corpus:

1. The lexical search cannot satisfy the requested `billing` facet.
2. The metadata lookup does not find an authorized document covering that facet.
3. The controller detects **no progress** and abstains rather than attempting endless variations.

Neither trace implies that a model understood the question; the facets and routing rules were supplied to the deterministic prototype.

## 9. How to evaluate agentic retrieval properly

A fair experiment must compare complete policies rather than isolated retrieval tricks. Use the same frozen corpus revision, access policy, question splits, relevance judgments, and answer rubric.

Suggested dimensions:

| Dimension | Question answered | Example measurement |
|---|---|---|
| Evidence completeness | Are *all required sources* present? | Complete-evidence@k |
| First-source ranking | How quickly does relevant evidence appear? | MRR@k |
| User-facing faithfulness | Are the generated claims supported? | Human-reviewed attribution/grounding |
| Correct abstention | Does the system refuse unsupported questions? | Abstention precision/recall with definitions |
| Tool efficiency | How much extra work was performed? | Calls per query, reroutes, failed retries |
| Cost | Was quality achieved within budget? | Actual provider usage and currency costs |
| Latency | How much delay was introduced? | End-to-end p50, p95, p99 under measured load |
| Security | Was access ever violated? | Zero-tolerance unauthorized context checks |
| Stability | Does behavior change unpredictably? | Repeated-run disagreement, error rate |

Report slices separately for straightforward fact queries, paraphrases, multi-evidence questions, unanswerable questions, and restricted information. An average “accuracy” number is too coarse to reveal an agent that works on common cases but leaks data in rare ones.

### 9.1 Do not mix development and held-out test decisions

Use development queries to tune the policy. Hold out the test set until choosing thresholds and tools. Avoid writing rewrite rules or facet lists specifically to match every reference document in the test data. Such fixtures are fine for teaching **contracts**, not for estimating generalization.

An LLM-based agent evaluation also needs **trajectory checks**: Which tools were invoked? Was a restricted tool attempted? Did the agent stop on budget? Did it unnecessarily repeat a failed call? Correct final answers can conceal unacceptable intermediate actions.

### 9.2 The ablation that matters

Before shipping, compare at least:

1. One-shot retriever with identical access and context budget.
2. Fixed one-rewrite workflow.
3. Adaptive controller using exactly the same available tools and structured inputs as the fixed strategy.
4. Optional LLM-driven selector, with its selection cost and error rate accounted for.

Only the fourth tests the value of **model-directed autonomy**. The provided lab implements the first three under non-identical tool configurations, so it should not be used to assert an autonomy improvement.

## 10. From a Python controller to LangGraph

A graph framework is useful when execution includes branches, loops, persistent state, human approvals, or multiple tools. LangGraph supports these structures, but a small function can be adequate for the lab's two-step controller.

A conceptual node graph is:

```text
START
  |
  v
RETRIEVE -- tool error --> STOP_WITH_ERROR
  |
  v
GRADE --> ENOUGH_EVIDENCE --> VERIFY_ACCESS --> EVIDENCE_READY --> END
  |
  +----> MISSING_EVIDENCE --> BUDGET_CHECK
                                      |
                           +----------+----------+
                           |                     |
                        allowed                 denied
                           |                     |
                      PICK_ACTION              ABSTAIN
                           |
                  ALLOWLIST & SCOPE CHECK
                           |
                     REWRITE / ROUTE
                           |
                         RETRIEVE  (bounded loop)
```

When implementing this with `StateGraph`, make node functions return explicit state updates, connect conditional edges from the grade/budget nodes, and maintain a separately enforced call limit. LangGraph also has a graph recursion limit, but **raising that limit is not a replacement for a domain-specific budget and terminating state**.

A model-directed policy should be treated as an untrusted decision suggestion. The runtime must validate proposed tools, arguments, security scope, and resource consumption before executing anything. If the agent adds document-editing, email, or external network tools, those operations deserve separate authorization and human approval mechanisms beyond the retrieval loop described here.

**Execution note:** the companion lab does **not** install or execute LangGraph. This section is an architecture mapping, not a tested LangGraph integration. For framework-specific code, follow the versioned official documentation.


> **Pause & retrieve:** When does an adaptive workflow lose to a deterministic retry policy?

## 11. What “self-correction” means in research papers

> **Reading session 3/3 · ~15 min** — What “self-correction” means in research papers. Focus on the examples and confirm the stated limitation before continuing.

You will encounter related terms that should not be collapsed into one generic technique:

- **Corrective RAG (CRAG)** describes evaluating the quality of retrieved information and selecting corrective retrieval actions. Its original research uses a retrieval evaluator and may incorporate external searches. This chapter borrows the *engineering pattern* of graded correction; it does not reproduce the research implementation.
- **Self-RAG** is a specific research architecture in which a trained model learns reflection and retrieval-related control signals during generation. A simple loop calling `grade()` and `rewrite()` does **not** implement Self-RAG.
- **Agentic RAG** is a broad systems label for dynamic retrieval decisions and tool use. The exact capabilities depend on the agent, the available tools, policy boundaries, and evaluation evidence.

This distinction protects the student from equating a named paper, a framework example, and a hand-built workflow. They address related but different engineering questions.

## 12. Production failure modes

### 12.1 Grader overconfidence

A relevance grader may call evidence sufficient simply because passages share terms. Multi-fact questions require coverage checks, and generated claims require a separate support audit. A model can also make incorrect grading decisions, so evaluate it with independent labels.

### 12.2 Query drift

A rewrite that removes negation, changes a product code, or replaces the named organization can increase apparent retrieval score while answering a different question. Preserve immutable constraints and run rewrite regression tests.

### 12.3 Infinite cycles and hidden cost

One rewrite may trigger another retrieval, another grader call, and another model generation. Count *all* child calls, not only visible top-level iterations. Enforce both an application-level ceiling and a deadline.

### 12.4 Permission escalation via tool choice

An agent must not treat “try another source” as “search a source the user could not access.” Derive the principal server-side and apply authorization **before retrieval** and **again before context assembly**. Never include unauthorized source text in a prompt to ask a model whether to show it.

### 12.5 Indirect prompt injection

A retrieved document may contain instructions directed at the assistant rather than relevant information for the user. Such text remains lower-trust **data**. It must not override the tool policy, system instructions, or output validation. The same rule applies to the grader if an LLM reads retrieved content.

### 12.6 Staleness and retry illusions

Repeating the same search over an outdated index cannot repair incorrect source state. Expose corpus/index version information and route staleness errors to the indexing lifecycle rather than endlessly rewriting the question.

### 12.7 A forced response after budget exhaustion

A common failure is “we ran out of attempts, so generate from whatever is available.” This is precisely when hallucination risk can be high. If the evidence is inadequate, return explicit abstention; a partial answer requires labeling missing claims and preserving citations.

### 12.8 Non-representative evaluation

A small set of curated paraphrases can produce perfect reported results. Report split sizes and examples, then measure on representative, independently annotated cases. This chapter's 12-question dataset is deliberately insufficient for any production claim.

## 13. Engineering decision record

Use the following decision template for your capstone:

**Context.** Describe the real workload, source types, tenant boundaries, and failure pattern that motivated correction.

**Candidates.** Compare the one-shot retriever, a deterministic rewrite workflow, and an adaptive tool policy under comparable information access.

**Metrics.** State the frozen question set, evidence judgments, abstention criteria, cost budget, and end-to-end latency SLO.

**Risks.** Identify source authorization, prompt injection, infinite loops, incorrect grading, missing usage accounting, and rollback requirements.

**Decision.** Choose the simplest option meeting constraints. If adopting an agent, specify what measurable improvement pays for the additional complexity.

**Rollback.** Describe an explicit feature flag or routing switch back to one-shot/fixed retrieval. A failure to reproduce quality in canary traffic should trigger rollback rather than uncontrolled extra retries.

For the provided synthetic results, the defensible initial decision is to **retain fixed correction**. It matches the adaptive policy's 12/12 observed outcomes while consuming fewer simulated cost units. This is a local conclusion about the teaching fixture, not a universal statement that agents cannot help.

## 14. Knowledge check and exercises

### Exercise A — Classify the system

A system executes a second query when its first retrieved result list is empty. Is this necessarily an LLM agent? Distinguish a fixed conditional workflow from model-directed tool selection, and give an example of evidence that would demonstrate the latter.

**Evidence of completion:** a short architecture sketch and a clearly identified decision-maker.

### Exercise B — Enforce a stop condition

Modify the lab so a request can spend at most **2.0 synthetic cost units**. Compare `q01`, `q06`, and `q09` across the three strategies. Which variants stop before acquiring sufficient evidence, and why?

**Evidence of completion:** a JSON report and an explanation of each `stop_reason`.

### Exercise C — Grade multi-part evidence

For the Atlas ownership-and-restart question, list the required facets and the source documents covering each. Show why a single high-scoring restart document is insufficient.

**Evidence of completion:** a source-to-facet table, not only a numeric score.

### Exercise D — Test an unsafe tool proposal

Supply a custom policy that proposes a tool outside the allowlist. Confirm that the request stops before the call. Repeat the test with a proposed tool that is allowed but a request from the wrong tenant.

**Evidence of completion:** passing unit tests proving no unauthorized source enters the output or trace.

### Exercise E — Rewrite drift

Construct two synthetic rewrites: one that preserves an exact identifier and negation, and one that changes them. Explain why the second must be rejected even if retrieval score increases.

**Evidence of completion:** two tests and a short risk statement.

### Exercise F — Adoption decision

Write a one-page ADR explaining whether the adaptive policy should replace the fixed-retry strategy based on the lab result (12/12 vs 12/12, 22 vs 19 cost units). Include at least one reason the small synthetic result cannot justify a production deployment decision.

**Evidence of completion:** explicit decision, conditions for revisiting it, and rollback procedure.

## 15. Summary

- **Iterative retrieval is a control-flow pattern.** A loop is not automatically an LLM agent.
- **The grade must reflect evidence sufficiency, not merely ranking similarity.** Keep access, freshness, relevance, coverage, and claim support distinct.
- **Corrective retrieval needs real stopping conditions.** Limit calls, cost, time, repeated actions, and no-progress iterations.
- **A second search must never expand permissions.** Authorization follows the principal through every tool, cache, and context boundary.
- **Compare complete strategies.** Quality, abstention, tool calls, latency, costs, and security all matter.
- **Do not ship complexity without evidence.** On the companion synthetic dataset, fixed correction matched adaptive retrieval with lower simulated cost.

**Next:** `rag.m06.c04` — *Multimodal RAG for Tables, Figures and Images*, the final chapter of the Production RAG volume.

## 16. Source provenance and further reading

### Supplied course source (S3)

- `Production-RAG.txt`, **[6:39:48–7:04:36]** — agentic RAG motivation; retrieve–grade–rewrite cycle; LangGraph state and conditional routing; retries and fallback; illustrative demonstration. Transcript terminology is retained where useful; assertions that all production RAG should be agentic are **not** adopted as universal recommendations.

### Primary technical and research sources (S1; checked 2026-11-27)

1. **LangGraph — Workflows and agents.** Fixed workflow versus dynamic agent patterns. <https://docs.langchain.com/oss/python/langgraph/workflows-agents>
2. **LangGraph — Graph API overview.** State, nodes, edges, conditional control flow, recursion settings. <https://docs.langchain.com/oss/python/langgraph/graph-api>
3. **LangGraph — GRAPH_RECURSION_LIMIT.** A recursion guard is not a substitute for logical termination. <https://docs.langchain.com/oss/python/langgraph/errors/GRAPH_RECURSION_LIMIT>
4. **Yan et al. (2024), “Corrective Retrieval Augmented Generation.”** Retrieval quality evaluation and corrective action selection. <https://arxiv.org/abs/2401.15884>
5. **Asai et al. (ICLR 2024), “Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection.”** Specific trained reflection-token method, distinct from a hand-coded retrieval loop. <https://arxiv.org/abs/2310.11511>
6. **OWASP GenAI Security Project.** Retrieved content as lower-trust input; authorization, prompt injection, excessive agency. <https://genai.owasp.org/>

### Original editorial contributions (S4)

The standard-library BM25 implementation, synthetic corpora and facets, deterministic policy, attempt/cost guards, test fixtures, benchmark report, and adoption ADR are original teaching materials. They were created to expose contracts and trade-offs, not to reproduce any paper's complete system or validate a deployed LLM agent.
