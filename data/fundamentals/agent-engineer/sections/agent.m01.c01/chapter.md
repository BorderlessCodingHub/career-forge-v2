---
id: agent.m01.c01
guide: agent-engineering
volume: 3
module: agent.m01
title: Agents, Chatbots and Deterministic Workflows
status: editorial-draft
language: en
version: 1.2.0
priority: core
level: foundational
kind: concept
curriculum_order: 1
source_topics:
- AGENT-01
- AGENT-24
source_coverage: partial
learning_objectives:
- Distinguish conversational model calls, predetermined workflows and dynamic agent loops, with costs and failure
  modes.
- Implement or inspect the chapter-specific deterministic lab and explain its evidence.
- Demonstrate a negative case involving trust, failure, state or resource boundaries.
- Defend a design decision using measurable outcomes and acknowledged limitations.
prerequisites: []
lab_path: ../labs/agent.m01.c01/
lab_archive: ../lab-archives/agent.m01.c01.zip
reading_sessions: 3
estimated_read_minutes: 45
external_framework_execution: not tested in required lab
source_material: agentic-engineering.txt (original user-provided transcript)
---

# Agents, Chatbots and Deterministic Workflows

> **Engineering question:** What changes when a model controls the next step rather than a fixed application rule?

## Orientation: the user problem and required evidence

The ongoing Career Forge project is an **Approval-Gated Technical Documentation Operations Assistant**. It reads an approved fictional technical runbook, prepares a proposed documentation update, and submits the change **only to a local mock store after independent human authorization**. The same reference architecture is used throughout this volume to make cross-chapter comparisons meaningful.

The service models the difference between scripted control flow and model-suggested next actions. The safest design keeps the tool gateway and action approvals in application code. Today's focus is **agents, chatbots and deterministic workflows**. The central mistake to avoid is accepting a plausible demonstration as proof of a bounded, secure and repeatable system. A transcript or tutorial showing one trajectory can teach the mechanics; it cannot establish performance over all inputs or certify production safety.

**Outcome to demonstrate:** Distinguish conversational model calls, predetermined workflows and dynamic agent loops, with costs and failure modes. The minimum assessed artifact is: Classify five application scenarios and justify the simplest architecture. Make the result reproducible, explain which evidence was observed, and record at least one limitation of the teaching fixture.

### Four assessable learning objectives

1. Distinguish conversational model calls, predetermined workflows and dynamic agent loops, with costs and failure modes.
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

Chatbots primarily return messages; a predetermined workflow follows application-owned transitions; a tool-using agent may ask a model to propose the next operation. Those categories can overlap: an agent can include fixed subgraphs, and a chatbot can call one supervised tool without becoming an open-ended planner.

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

Chatbots primarily return messages; a predetermined workflow follows application-owned transitions; a tool-using agent may ask a model to propose the next operation. Those categories can overlap: an agent can include fixed subgraphs, and a chatbot can call one supervised tool without becoming an open-ended planner.

**Applied to the reference assistant:** The minimum viable architecture is a fixed read–draft–review sequence; an adaptive model may only propose bounded tool choices. When designing this element, record the allowed input, validated output, and decision owner. The system must not infer privileges from natural-language claims, even when those claims originate in the model or a document. A failure of this boundary is a contract violation, not merely an answer-quality issue.
### 2. State and mechanism

Compare a documentation lookup that always fetches a known policy with an incident investigation that must choose among several evidence sources. The first has no material planning ambiguity. The second may benefit from conditional selection if that benefit survives a paired test.

**Applied to the reference assistant:** The minimum viable architecture is a fixed read–draft–review sequence; an adaptive model may only propose bounded tool choices. When designing this element, record the allowed input, validated output, and decision owner. The system must not infer privileges from natural-language claims, even when those claims originate in the model or a document. A failure of this boundary is a contract violation, not merely an answer-quality issue.
### 3. Quality evidence

Delegation should be measured, not assumed. Tool calls create new failure, permission, latency and cost surfaces. A design review must explain which decisions the model makes, what the application enforces, and what humans retain.

**Applied to the reference assistant:** The minimum viable architecture is a fixed read–draft–review sequence; an adaptive model may only propose bounded tool choices. When designing this element, record the allowed input, validated output, and decision owner. The system must not infer privileges from natural-language claims, even when those claims originate in the model or a document. A failure of this boundary is a contract violation, not merely an answer-quality issue.


**Checkpoint 1:** What changes when a model controls the next step rather than a fixed application rule? Answer in two or three sentences, identifying the owner of the next step and one way the system could incorrectly extend its authority. Then compare your description against the table above.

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

Compare a documentation lookup that always fetches a known policy with an incident investigation that must choose among several evidence sources. The first has no material planning ambiguity. The second may benefit from conditional selection if that benefit survives a paired test.

The lab uses only local fictional ACME and Globex data. `agent_core.py` implements the common contracts; `scenario_runner.py` contains the chapter's own scenario. `run_lab.py` executes it and writes a JSON report; `fixtures/expected.json` records the expected outcome. Every chapter has topic-specific assertions as well as shared security and release controls.

**Focused source excerpt** from the actual runnable scenario (read the full file for any setup dependencies):

```python
        cases=[{'id':str(i),'fixed':v,'scripted_agent':a,'agent_cost':cost} for i,(v,a,cost) in enumerate([(1,1,2),(1,1,3),(1,0,4),(0,1,3),(1,1,2)],1)]
        return {'architectures':{'chatbot':'single model response','workflow':'fixed route','agent':'model-suggested next operation'},'comparison':compare_designs(cases)}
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
  "architectures": {
    "agent": "model-suggested next operation",
    "chatbot": "single model response",
    "workflow": "fixed route"
  },
  "comparison": {
    "cases": 5,
    "fixed_success": 4,
    "preferred": "fixed",
    "scripted_agent_cost_units": 14,
    "scripted_agent_success": 4
  }
}
```

### Interpret the result correctly

Delegation should be measured, not assumed. Tool calls create new failure, permission, latency and cost surfaces. A design review must explain which decisions the model makes, what the application enforces, and what humans retain.

Ask two questions of every observed field: **What does this prove?** and **What remains untested?** For example, `denied` proves that the local application policy blocked a particular request. It does not prove a deployed service correctly authenticates users. A restored SQLite checkpoint proves persistence for that simulated local test, not exactly-once effects across distributed failures. An apparently correct answer proves little about source attribution unless the source revision and access scope are verified.

**Checkpoint 2:** Re-run the laboratory, identify the field that corresponds to the module's acceptance criterion, and write the *counterfactual*: which incorrect result would indicate a broken boundary? Keep the command output alongside your explanation.

---

## Session 3 — Reliability, evaluation and production judgment

### Failure taxonomy and trade-offs

A successful demonstration of one agent trajectory does not establish that the agent reliably chooses correct tools. Compare task-success labels, invalid actions, call counts, and abstention on a frozen dataset, not a marketing claim about autonomy.

A comprehensive evaluation needs positive cases, denied cases, malformed tool arguments, temporary failures and incomplete evidence. These dimensions are not interchangeable: high task completion does not excuse a critical unauthorized operation, and a fast response does not demonstrate a reliable result. The critical gate belongs outside any average-quality calculation.

| # | Pitfall to detect | Reproducible guardrail |
|---|---|---|
| 1 | Confusing a fluent chat answer with autonomous task completion. | Write a negative regression case and define the expected stop or fallback. |
| 2 | Treating model-created tool arguments as privileges. | Write a negative regression case and define the expected stop or fallback. |
| 3 | Declaring the agent superior without a paired baseline. | Write a negative regression case and define the expected stop or fallback. |

### The limits of the demonstration

The offline exercise uses predetermined scripted tool choices. It tests architecture contracts, not actual model choice or a real language-agent accuracy measurement.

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

The same principle generalizes to agents, chatbots and deterministic workflows: define valid boundaries first, then measure success only among operations that remain inside those boundaries. Capture separate counters for denied attempts, missing evidence, repeated steps and time budget exhaustion. A change that increases the number of fluent outputs while increasing unauthorized operations is not ready to release.

### Required exercises

1. **Architecture:** Classify five application scenarios and justify the simplest architecture. Submit a diagram or typed transition table that shows which component owns each decision.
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

For this chapter, the required artifact is: **Classify five application scenarios and justify the simplest architecture.** The student should also retain a concrete denial or failure trace, not just a passing happy-path sample. The next chapter builds on that artifact and adds another operational boundary.

## Sources, provenance and limits

**Original supplied material:** `agentic-engineering.txt`. The syllabus maps this chapter to:

- `AGENT-01` — supported, `agentic-engineering.txt` [38:27].
- `AGENT-24` — partial, `agentic-engineering.txt` not individually time-checked in current audit.

The provided transcript illustrates the topic using framework demonstrations and informal explanations. Where it suggests that an orchestration framework is mandatory or that agentic complexity always improves performance, the chapter instead treats these as design hypotheses requiring a paired test.

**Primary official references (technology context, independently consulted):**

- **LangGraph — Workflows and Agents.** https://docs.langchain.com/oss/python/langgraph/workflows-agents
- **LangGraph — Overview.** https://docs.langchain.com/oss/python/langgraph/overview

**Editorial additions:** The fictional service scenario, 30 per-chapter decision exercises, mock approval gateway, authorization gates, resource budgets, and tests are original teaching contributions. They are not quotations from the transcript. Framework API versions and live model integrations must be validated when the optional extension is executed.

**Publication status:** Chapter content authored and local synthetic lab verified; human peer review, live framework integration and learner usability testing remain open.
