---
id: eval.m01.c01
module: eval.m01
guide: llm-evaluation-observability
title: Why Evaluate LLM Applications?
language: en
kind: concept
level: foundational
status: editorial-draft-offline-lab-verified
version: 1.2.0
pedagogical_sessions: 3
read_minutes_estimate: 45
practice_minutes_estimate: 45
priority: core
prerequisites: []
source_topics:
- EVAL-01
source_coverage: partial
learning_objectives:
- Explain and contrast the evidence requirements, methods and limits of Why Evaluate LLM Applications?.
- Implement the chapter's deterministic evidence or metric contract on a frozen synthetic fixture.
- Interpret a positive and negative case, including an explicit limitation and a failure decision.
- Defend a testable adoption, monitoring or release policy and name the further validation required.
lab_path: ../labs/eval.m01.c01/
verification_status: offline-testing-only; external technical and learner review pending
---

# Why Evaluate LLM Applications?

> **Engineering question:** Why is a working demo not evidence of product quality?

**Volume 02 — LLM Evaluation & Observability · Evaluation Foundations & Quality Contracts**  
**Status:** authored educational draft, with a real offline Python demonstration but no inference from a live LLM.

The task for this chapter is specific: **Explain quality as a task-dependent, measurable property rather than a generic model score**. Instead of beginning with a vendor dashboard or an uncalibrated model judge, begin with a **falsifiable contract**. A student should finish the chapter able to reproduce the laboratory result, show an example where the contract fails, and explain what the test cannot establish about a production system.

### Before you start

**Prerequisites:** Python basics, JSON, and familiarity with user-facing software tasks. **Source map:** EVAL-01; the approved curriculum describes this topic as `partial` coverage in its original transcripts. The chapter adds new examples and implementation where needed.

### Four observable objectives

1. Explain and contrast the evidence requirements, methods and limits of Why Evaluate LLM Applications?.
2. Implement the chapter's deterministic evidence or metric contract on a frozen synthetic fixture.
3. Interpret a positive and negative case, including an explicit limitation and a failure decision.
4. Defend a testable adoption, monitoring or release policy and name the further validation required.

### Learning route

| Session | Learn | Check | Reading target |
|---|---|---|---|
| 1 | Meaning, model of evidence, distinctions | Can you name the smallest valid quality claim? | ~15 min |
| 2 | Implementation, fixtures, result interpretation | Can you reproduce and falsify a contract? | ~15 min |
| 3 | Operational decisions, risks and assessment | What extra evidence is required before release? | ~15 min |

Reading times are editorial targets, not measured learner completion times. The lab and exercises require additional practice.

---

## Session 1 — Understanding the quality claim

### 1.1 The essential concept

A task-specific evaluation is a predeclared way to judge an application response against the user's real task. It is not a model leaderboard or a screenshot of a successful chat. The unit under test can be a label, an answer with evidence, a tool trajectory, or a full workflow. Establish what behavior matters, whose reference is authoritative, and what mistakes cannot be tolerated. Report ordinary cases separately from restricted or high-impact cases.

The distinction matters because product behavior is a chain of decisions, not a single model output. When a team says a change is "better," ask: **better for which task, on which cases, with which reference, under whose authorization and at what operational cost?** This question does not reject probabilistic measurement. It ensures the meaning of a numerical result is narrow enough to be checked by another engineer.

### 1.2 What belongs to the evidence and what belongs to inference?

A technical-documentation assistant answers escalation questions, routes incidents, and extracts ticket priority. A fluent response does not prove it used the right runbook. A syntactically valid JSON object can still contain the wrong priority. The fixture gives a small apparent success rate but includes a critical restricted-source error. Its release policy blocks that error, even if routine requests pass.

An evaluation design should store the **input** and the **reference** separately from the program that makes a decision. The runtime must not look up held-out answers to choose its behavior. A score returned by a test harness can be authoritative only about the particular programmed check; a correct metric calculation does not validate an incorrect reference. When the required truth is unavailable, record the case as *unjudged* or as a contract-defined *abstention*, depending on which condition applies.

### 1.3 Three layers that should not be merged

| Layer | Its role in this chapter | What it cannot prove |
|---|---|---|
| **A passing demo** | Provide a first observable behavior or representation | That the full task or user population is satisfied |
| **A reviewed evaluation** | Add a controlled measurement or a clearer evidence requirement | That all source truth, permissions or sampling assumptions are valid |
| **A release decision** | Decide whether evidence supports a bounded change | That the change will work perfectly for unseen requests |

These layers may interact, but an experiment should make their responsibilities inspectable. Resist the urge to replace a source-backed or deterministic rule with an LLM merely to make the workflow appear more agentic.

**Check 1 — Understanding:** Write two sentences that answer the central question and name an observable counterexample. Your answer must identify which statement is a measured fact and which is an interpretation.

---

## Session 2 — Mechanism and reproducible laboratory

### 2.1 The actual procedure

Start from a concrete user journey: input, expected authorized behavior, evidence, and failure cost. Create one positive example and a contrasting negative or unanswerable example. Freeze both before changing the application. Run the baseline and proposed version with the same policy, dataset and evaluation function. Record regressions individually instead of reporting just a headline aggregate.

A minimal runnable evaluation should therefore include **stable case IDs**, a deterministic input fixture, an evaluation function, expected results for both positive and negative cases, and a report that distinguishes measured outputs from open questions. In production, substitute audited source data and real application invocations only after those inputs are properly authorized and their handling requirements are understood.

The methodology for this chapter can be represented as:

```mermaid
flowchart TD
  A[Define task and approved input] --> B[Freeze reference and relevant scope]
  B --> C[Execute chapter evaluation rule]
  C --> D{Contract holds?}
  D -->|Yes| E[Report bounded evidence]
  D -->|No| F[Record failure and next experiment]
  E --> G[Decide on review or next test]
  F --> G
```

### 2.2 Working with the Python lab

The companion folder `labs/eval.m01.c01/` is a **standard-library-only** Python project. Its `fixtures/cases.json` file contains invented examples; `labkit.py` implements the topic-specific rule; and `run_lab.py` writes a deterministic report. None of the labs require network access, an API key, a model provider or a GPU. The unit tests verify both good and deliberately invalid cases.

```bash
cd labs/eval.m01.c01
python run_lab.py
python -m unittest discover -s tests -v
```

The programmatic entry point is:

```python
import json
from pathlib import Path
from labkit import run_topic

fixture = json.loads(Path("fixtures/cases.json").read_text())
result = run_topic("overview", fixture)
print(json.dumps(result, indent=2, sort_keys=True))
```

**Synthetic case excerpt:**

```json
{
  "actual": "runbook",
  "expected": "runbook",
  "id": "o1",
  "input": "Where is the runbook?"
}
```

**Executed result excerpt:**

```json
{
  "critical_failures": [
    "o2"
  ],
  "judged": 3,
  "pass_rate": 0.666667,
  "passed": 2,
  "release": "NO_GO",
  "unjudged": 1
}
```

Do not interpret this result as a model benchmark. The evaluator actually ran on known data, but the data itself was authored for teaching. In particular, passing a permission-shaped fixture proves that a conditional check behaves as coded; it is not a penetration test of a deployed identity provider.

### 2.3 Interpreting the measure

**Technical metric or contract:** Judged pass rate = approved passing cases ÷ reviewed, judged cases; do not include unjudged examples in the denominator.

In reporting, state both numerator and denominator, or the exact decision logic when a ratio is inappropriate. Report sample size and missing labels. A machine-readable result should retain the case IDs that failed so another engineer can reproduce the defect. If a numerical result cannot be computed legitimately, prefer `null`, an explicit exception, or a refusal to make the claim over a convenient default of zero.

### 2.4 A counterexample matters more than a flattering demo

Construct a mutation of the fixture that should violate an invariant. For instance, remove a required field, change the source reference, swap a label, alter authorization scope, or exceed a work limit as appropriate to this chapter. Then explain *why* the implementation must reject or flag it. The lab tests include schema failures and intentionally broken scenarios; read at least one of them before writing your own.

**Check 2 — Implementation:** Run the lab and report the observed output for the first case. Change one field in a copy of the fixture and predict the outcome before running the code. Do not edit the canonical fixture merely to get a better score.

---

## Session 3 — From a score to an engineering decision

### 3.1 Failure modes and negative boundaries

Be wary of test sets made entirely from developer demos, unknown ground truths, and metrics that use only output format. A passing offline exact-match check cannot verify access-control enforcement: that needs server-side permission integration tests. An unjudged example must remain visibly unjudged, not silently count as correct or incorrect.

This chapter is part of the broader evaluation lifecycle, so failure investigation must preserve **scope and provenance**. When a test involves documents or conversations, do not expose the underlying material in publicly shared logs. For synthetic data, keep the exercise intentionally fictional. For a real service, retention, access, consent/legal basis and evaluator permissions need an independent review.

A good report contains a `known limitations` section. It should state whether the evaluator has seen a real model response, whether judgments are human-reviewed, whether the dataset is representative, and whether the output can support any population-level or causal claim. Negative cases should never be deleted simply because they lower the headline score.

### 3.2 Decisions and trade-offs

Release is a risk decision informed by evidence, not the result of a single scalar. Require an agreed quality contract, negative tests for important boundaries, a reviewed dataset and an owner willing to sign the residual risks. Add observed failures to the regression set after source and labeling review.

A change can pass a deterministic smoke test and fail a domain-quality test. Conversely, a candidate can improve a task-quality score but violate an operational budget or an access-control invariant. Strong release processes treat these as distinct gates, record the person responsible for a decision, and provide an explicit next action for each failing condition.

### 3.3 A production-ready extension path

1. **Data:** replace fictional samples with approved, versioned records drawn from the intended workload. Track missing and disputed references.
2. **Measurement:** compare the existing deterministic check to domain review; add a model judge only where semantic judgments truly require one.
3. **Reliability:** define timeouts, rate limits, retry budgets and evaluator failure policy before adding live services.
4. **Observability:** connect outcome IDs to privacy-safe traces and request/version metadata, not unbounded copies of user inputs.
5. **Change control:** freeze the baseline, make one controlled modification, compare per-case changes and investigate regressions.
6. **Release:** preserve mandatory safety gates and seek reviewer approval rather than treating a metric threshold as automatic permission to deploy.

Some of these controls are developed in later chapters. This is intentional scaffolding: early chapters define what the checks mean, and subsequent modules develop reproducible datasets, robust judges, trace analysis, CI gates and governance.

### 3.4 A decision record you can defend

Write a one-page Architecture/Evaluation Decision Record (ADR) with five labeled paragraphs: **problem**, **baseline**, **measurement and references**, **risk and limitations**, and **decision with rollback**. Base the decision on evidence your lab truly produced. If no integration with a real provider was tested, state that plainly. Use “eligible for further review” rather than “production certified.”

**Check 3 — Decision:** Classify three product requests into tasks, risks and quality dimensions. Name at least one reason the synthetic fixture cannot establish generalization or causal benefit.

---

## 4. Applied exercises and review rubric

**Exercise 1 — Reproduce.** Run `run_lab.py` without modifying the fixture, save `results/report.json`, and identify one decisive field in the result. Include the exact chapter ID and source fixture version in your notes.

**Exercise 2 — Falsify.** Create a copy of one example with a failed quality assumption. Explain which invariant should fail and whether the evaluator rejects it, reports a failure, or marks it unjudged. Add a test; do not alter the frozen reference set to hide a regression.

**Exercise 3 — Compare.** Propose a baseline and a candidate that change exactly one intended factor. Decide which cases need independent labels, which effects would be measurable, and which causal claims would still be unsupported.

**Exercise 4 — Operationalize.** Propose privacy-safe telemetry, an escalation owner, a release veto, and a rollback trigger appropriate to **Why Evaluate LLM Applications?**. Explain how the policy differs from an arbitrary average-score threshold.

**Exit rubric (100 points):** concept distinctions 20; reproducible lab 25; negative tests and limitations 25; case-level analysis 15; operational decision and documentation 15. Scores do not override data-access failures. Keep the lab reports and tests with the work you submit.

## 5. Knowledge checks and model answers

**Q1. What exactly did the laboratory establish?** It established that the specified deterministic evaluator produced the reported results from the declared, fictional input records. It did not test a live LLM, unknown source truth or a production service.

**Q2. When should a result be unjudged rather than scored zero?** When the required authoritative reference or approved review is missing. Zero is a valid bad score only when a rubric defines it and the case is actually judged.

**Q3. Can an impressive average compensate for a confirmed critical access-control failure?** No, if the published acceptance policy treats that boundary as a veto. The risk decision must remain independent of the aggregate statistic.

**Q4. What further evidence would justify rolling the technique into production?** Realistic, reviewed examples; an independent evaluator agreement check where needed; negative and boundary tests; versioned runs; trustworthy privacy controls; and operational validation on the target application.

## 6. Summary and next step

**Key takeaway:** Explain quality as a task-dependent, measurable property rather than a generic model score. The lab supplies a reproducible starting point, not a universal benchmark. Your goal is to construct claims that are narrow enough to be true, supported enough to be reviewed, and actionable enough to guide an engineering change.

**Next chapter:** `eval.m01.c02` — Quality Dimensions: Correctness, Relevance, Faithfulness and Utility.

## 7. Sources and verification boundaries

**Curriculum:** `career-forge-llm-evaluation-curriculum-v1.json`, approved chapter ID/title, outcome, assessment and source coverage. **Source-derived from supplied transcripts:** The supplied transcript contains adjacent material: Production-RAG.txt at 1:53:23 (adjacent retrieval-quality discussion). This chapter's formal evaluation method and laboratory are independently authored extensions; the transcript does not validate their full formulas or code.

**Primary technical reading (checked 2026-11-28):**

- [LangSmith: Evaluation types](https://docs.langchain.com/langsmith/evaluation-types) — Offline and online evaluator surfaces; compare across versions.

**Editorial material:** the fixture, numerical decisions, case-specific examples, questions, rubric, lab code and release decisions are original educational additions. The guide does not claim a real provider test or human learner validation. SDK examples are deliberately vendor-neutral; official API shapes and pricing must be reconfirmed when students implement live integrations.
