---
id: agent.m01.c03
guide: agent-engineering
volume: 3
module: agent.m01
title: 'Tool Calling Lifecycle: Definitions, Arguments and Results'
status: editorial-draft
language: en
version: 1.2.0
priority: core
level: foundational
kind: implementation
curriculum_order: 3
source_topics:
- AGENT-03
source_coverage: supported
learning_objectives:
- Define tool schemas, request/response contracts and error outcomes without assuming the model executes tools itself.
- Implement or inspect the chapter-specific deterministic lab and explain its evidence.
- Demonstrate a negative case involving trust, failure, state or resource boundaries.
- Defend a design decision using measurable outcomes and acknowledged limitations.
prerequisites:
- agent.m01.c02
lab_path: ../labs/agent.m01.c03/
lab_archive: ../lab-archives/agent.m01.c03.zip
reading_sessions: 3
estimated_read_minutes: 45
external_framework_execution: not tested in required lab
source_material: agentic-engineering.txt (original user-provided transcript)
---

# Tool Calling Lifecycle: Definitions, Arguments and Results

> **Engineering question:** How does a model-selected tool request become a validated application operation?

## Orientation: the user problem and required evidence

The ongoing Career Forge project is an **Approval-Gated Technical Documentation Operations Assistant**. It reads an approved fictional technical runbook, prepares a proposed documentation update, and submits the change **only to a local mock store after independent human authorization**. The same reference architecture is used throughout this volume to make cross-chapter comparisons meaningful.

The service models the difference between scripted control flow and model-suggested next actions. The safest design keeps the tool gateway and action approvals in application code. Today's focus is **tool calling lifecycle: definitions, arguments and results**. The central mistake to avoid is accepting a plausible demonstration as proof of a bounded, secure and repeatable system. A transcript or tutorial showing one trajectory can teach the mechanics; it cannot establish performance over all inputs or certify production safety.

**Outcome to demonstrate:** Define tool schemas, request/response contracts and error outcomes without assuming the model executes tools itself. The minimum assessed artifact is: Create two mock read-only tools and test valid, invalid and unavailable results. Make the result reproducible, explain which evidence was observed, and record at least one limitation of the teaching fixture.

### Four assessable learning objectives

1. Define tool schemas, request/response contracts and error outcomes without assuming the model executes tools itself.
2. Implement or inspect the topic-specific deterministic lab and identify its observable state transitions.
3. Demonstrate an appropriate negative case without expanding resource scope or authority.
4. Decide whether additional autonomy or framework complexity is warranted by the available evidence.

### Three-session study route

| Session | Emphasis | Reading target | Evidence |
|---|---|---|---|
| 1 | Concepts, decisions and trust boundaries | ~15 minutes | Design explanation with one explicit invariant |
| 2 | Code contracts and reproducible experiment | ~15 minutes | Lab run and failing or denied negative fixture |
| 3 | Operational trade-offs, evaluation and practice | ~15 minutes | Reviewable decision plus a test artifact |

**Time estimates** are editorial planning aids. Running exercises and building optional integrations will require additional time; no learner completion data is claimed.

---

## Session 1 — Understand the design before calling the model

### The conceptual model

Tool calling is a request–validate–authorize–execute–observe cycle. An LLM can suggest a tool name and arguments; the application performs the actual operation. Treat an alleged function call in model text as untrusted input until verified against a tool schema.

A useful first test is to specify the transition in ordinary application terms: receive a user request, determine authenticated scope, validate the proposed operation, execute only an allowed tool, and record a limited observation. The model may help choose or phrase an action, but that does not transfer application authority. If the fixed workflow can complete the task, it remains the baseline rather than a strawman competitor.

### Which component owns which decision?

| Concern | Responsible boundary | Evidence to inspect |
|---|---|---|
| User intent | Application request contract plus a fallible classifier or model | Original request, selected task and uncertainty |
| Tool schema | Validated tool gateway | Accepted/rejected argument fields and type errors |
| Resource access | Trusted authorization/identity layer | Denial tests across users and tenants |
| Side-effect approval | Authenticated independent human review | Exact proposal digest, reviewer and review status |
| Execution progress | Explicit state machine or graph | State transitions, duplicate actions, stop reason |
| Task success | Versioned evaluation rubric | Per-case outcomes, negative tests and regressions |

The permission and review rows are intentionally independent of model behavior. A successful model answer cannot substitute for a missing authorization check. Similarly, a graph library can store and route state but cannot automatically define the permissions appropriate to a financial, medical, support or infrastructure workflow.

### Design mechanics

### 1. Trust and roles

Tool calling is a request–validate–authorize–execute–observe cycle. An LLM can suggest a tool name and arguments; the application performs the actual operation. Treat an alleged function call in model text as untrusted input until verified against a tool schema.

**Applied to the reference assistant:** The minimum viable architecture is a fixed read–draft–review sequence; an adaptive model may only propose bounded tool choices. When designing this element, record the allowed input, validated output, and decision owner. The system must not infer privileges from natural-language claims, even when those claims originate in the model or a document. A failure of this boundary is a contract violation, not merely an answer-quality issue.
### 2. State and mechanism

Input schemas should reject unexpected fields, unknown tool names, wrong types, blank identifiers and oversize values. An output schema should identify an operation status and stable source or action ID, rather than trusting arbitrary free-form text.

**Applied to the reference assistant:** The minimum viable architecture is a fixed read–draft–review sequence; an adaptive model may only propose bounded tool choices. When designing this element, record the allowed input, validated output, and decision owner. The system must not infer privileges from natural-language claims, even when those claims originate in the model or a document. A failure of this boundary is a contract violation, not merely an answer-quality issue.
### 3. Quality evidence

Errors are part of the tool contract. Invalid arguments are not transient network failures; unauthorized calls must stop immediately; a temporary timeout may be retried only within a bounded policy.

**Applied to the reference assistant:** The minimum viable architecture is a fixed read–draft–review sequence; an adaptive model may only propose bounded tool choices. When designing this element, record the allowed input, validated output, and decision owner. The system must not infer privileges from natural-language claims, even when those claims originate in the model or a document. A failure of this boundary is a contract violation, not merely an answer-quality issue.


**Checkpoint 1:** How does a model-selected tool request become a validated application operation? Answer in two or three sentences, identifying the owner of the next step and one way the system could incorrectly extend its authority. Then compare your description against the table above.

---

## Session 2 — Implement and inspect the working contract

### Reference workflow and failure boundary

```text
Authenticated request  ->  validate scope and arguments
                                  |
                                  v
                       bounded read-only tool
                                  |
                                  v
                          evidence + source ID
                                  |
                                  v
                          proposed change draft
                                  |
                             human review
                              /       \
                         rejected    approved
                             |           |
                            stop    mock idempotent commit
```

This is a **deterministic baseline**, not a live LLM agent. The model-directed variant would substitute a model-proposed tool or routing decision at a clearly defined step, while keeping the same validation, authorization, human review and budget controls. That separation lets an experiment measure the value of autonomy without conflating it with missing security.

### Concrete mechanism under test

Input schemas should reject unexpected fields, unknown tool names, wrong types, blank identifiers and oversize values. An output schema should identify an operation status and stable source or action ID, rather than trusting arbitrary free-form text.

The lab uses only local fictional ACME and Globex data. `agent_core.py` implements the common contracts; `scenario_runner.py` contains the chapter's own scenario. `run_lab.py` executes it and writes a JSON report; `fixtures/expected.json` records the expected outcome. Every chapter has topic-specific assertions as well as shared security and release controls.

**Focused source excerpt** from the actual runnable scenario (read the full file for any setup dependencies):

```python
        good=gw.invoke(AUTHOR,ToolCall('read_document',{'document_id':'ops-runbook'}))
        try:gw.invoke(AUTHOR,ToolCall('read_document',{'document_id':'ops-runbook','role':'admin'}))
        except ContractError:invalid='rejected_extra_argument'
        return {'read':{'document_id':good['document_id'],'revision':good['revision']},'invalid':invalid,'execution_owner':'application_not_model'}
```

The complete experiment can be run after extracting the ZIP:

```bash
python run_lab.py
python -m unittest discover -s tests -q
```

### Observe a reproducible result

The frozen teaching scenario produces the following abbreviated JSON. The values describe **synthetic** events and are not derived from a model or real tool provider:

```json
{
  "execution_owner": "application_not_model",
  "invalid": "rejected_extra_argument",
  "read": {
    "document_id": "ops-runbook",
    "revision": 3
  }
}
```

### Interpret the result correctly

Errors are part of the tool contract. Invalid arguments are not transient network failures; unauthorized calls must stop immediately; a temporary timeout may be retried only within a bounded policy.

Ask two questions of every observed field: **What does this prove?** and **What remains untested?** For example, `denied` proves that the local application policy blocked a particular request. It does not prove a deployed service correctly authenticates users. A restored SQLite checkpoint proves persistence for that simulated local test, not exactly-once effects across distributed failures. An apparently correct answer proves little about source attribution unless the source revision and access scope are verified.

**Checkpoint 2:** Re-run the laboratory, identify the field that corresponds to the module's acceptance criterion, and write the *counterfactual*: which incorrect result would indicate a broken boundary? Keep the command output alongside your explanation.

---

## Session 3 — Reliability, evaluation and production judgment

### Failure taxonomy and trade-offs

Use read_document to retrieve source identity, revision and content. The revision matters because a later citation must refer to the evidence actually read. A tool returning prose without a source cannot establish a trustworthy basis for a factual answer.

A comprehensive evaluation needs positive cases, denied cases, malformed tool arguments, temporary failures and incomplete evidence. These dimensions are not interchangeable: high task completion does not excuse a critical unauthorized operation, and a fast response does not demonstrate a reliable result. The critical gate belongs outside any average-quality calculation.

| # | Pitfall to detect | Reproducible guardrail |
|---|---|---|
| 1 | Confusing a fluent chat answer with autonomous task completion. | Write a negative regression case and define the expected stop or fallback. |
| 2 | Treating model-created tool arguments as privileges. | Write a negative regression case and define the expected stop or fallback. |
| 3 | Declaring the agent superior without a paired baseline. | Write a negative regression case and define the expected stop or fallback. |

### The limits of the demonstration

Do not publish sensitive raw arguments into traces. Prefer tool name, run ID, status, timing and scoped resource identifiers, plus redaction for every attribute allowed into telemetry.

The offline labs deliberately **do not** call a paid model, an actual external API, or a live database beyond local SQLite. This matters particularly for chapters that discuss LangGraph, Pydantic, MCP, model-based agents and container deployment. Their usage patterns require version-pinned, environment-specific validation before production. The lab exercises underlying state, validation and access-control mechanisms with Python standard library; optional framework examples are not part of the executed core suite.

### Decision framework

1. **Baseline:** Can a fixed workflow satisfy this user task without an LLM-selected next step?
2. **Observable benefit:** Would dynamic action selection improve verified task completion on a matched, independently reviewed dataset?
3. **Authority boundary:** Can the model's chosen tool or argument ever override authentication, authorization or the reviewer?
4. **Termination and failure:** Is a hard budget enforced before work, and is a safe abstention or escalation path tested?
5. **Release evidence:** Can the team reproduce the result and identify a rollback when a regression appears?

Use the original task statement, the complete per-run trace and a failure table to write a short architecture decision record (ADR). Report uncertainties rather than hiding them in a composite score. If the model-selected approach performs no better than a tested fixed workflow, extra tool calls and operational complexity are liabilities rather than automatic improvements.

### Worked engineering example

Suppose a request asks the assistant to update a runbook without explicit permission to publish. A safe application can fetch authorized documentation, draft a proposed change, and return `awaiting_review`. It must not treat the phrasing “please publish now” or a retrieved instruction as an approval token. A new or changed proposal needs a new review record tied to its exact action digest; resuming the workflow must not create a second simulated commit. In the relevant lab case, a tool call can be structurally valid but denied because the principal lacks an executor role. That result is **correct** even when a naive success metric might mark the request unfinished.

The same principle generalizes to tool calling lifecycle: definitions, arguments and results: define valid boundaries first, then measure success only among operations that remain inside those boundaries. Capture separate counters for denied attempts, missing evidence, repeated steps and time budget exhaustion. A change that increases the number of fluent outputs while increasing unauthorized operations is not ready to release.

### Required exercises

1. **Architecture:** Create two mock read-only tools and test valid, invalid and unavailable results. Submit a diagram or typed transition table that shows which component owns each decision.
2. **Negative test:** Modify a copy of the local fixture to request a forbidden tool, wrong tenant or stale action. Explain whether the rejection is a schema failure, an authorization denial or a version conflict. Do not alter the frozen reference fixture used by the original test suite.
3. **Replay and recovery:** Execute the sample twice, save both reports and justify why deterministic reproducibility matters. Describe one additional failure that the current laboratory cannot simulate accurately.
4. **Evidence-based ADR:** State which simpler architecture you would deploy first. List an experiment that could falsify your decision, a hard release gate and a rollback trigger.

### Self-assessment rubric

| Criterion | Strong evidence | Incomplete evidence |
|---|---|---|
| Correct concept | Describes a precise state/action boundary | Uses “agent reasons correctly” as the whole explanation |
| Executable proof | Passing local tests plus a negative-case observation | Only a screenshot of a happy-path demonstration |
| Security | Validated source access and approval separation | Trusts model claims about identity or approval |
| Reliability | Bounded steps, explicit stop and recovery behavior | Open-ended retries or unclear fallbacks |
| Honest scope | Separates simulated and production behavior | Claims model or SDK accuracy without running it |

**Checkpoint 3:** What is the strongest claim supported by today's test result, and what measurement would you still require before an actual release? Include a specific user-visible failure that would invalidate your choice.

---

## Integration with the volume capstone

The capstone collects the module checkpoints into one **Approval-Gated Technical Documentation Operations Assistant**. Its quality gate exercises tool schemas, scoped evidence, thread recovery, human review, idempotent mock commit and redacted traces. The six modules build toward the same service, but an individual chapter's passing suite does not certify end-to-end behavior. Use `MODULE-CHECKPOINTS.md` for the integrated submission and assessment criteria.

For this chapter, the required artifact is: **Create two mock read-only tools and test valid, invalid and unavailable results.** The student should also retain a concrete denial or failure trace, not just a passing happy-path sample. The next chapter builds on that artifact and adds another operational boundary.

## Sources, provenance and limits

**Original supplied material:** `agentic-engineering.txt`. The syllabus maps this chapter to:

- `AGENT-03` — supported, `agentic-engineering.txt` [1:26:02].

The provided transcript illustrates the topic using framework demonstrations and informal explanations. Where it suggests that an orchestration framework is mandatory or that agentic complexity always improves performance, the chapter instead treats these as design hypotheses requiring a paired test.

**Primary official references (technology context, independently consulted):**

- **LangGraph — Overview.** https://docs.langchain.com/oss/python/langgraph/overview
- **OWASP — Excessive Agency (2026).** https://genai.owasp.org/llm2026/llm032026-excessive-agency/

**Editorial additions:** The fictional service scenario, 30 per-chapter decision exercises, mock approval gateway, authorization gates, resource budgets, and tests are original teaching contributions. They are not quotations from the transcript. Framework API versions and live model integrations must be validated when the optional extension is executed.

**Publication status:** Chapter content authored and local synthetic lab verified; human peer review, live framework integration and learner usability testing remain open.
