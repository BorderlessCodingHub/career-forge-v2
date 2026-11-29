---
id: eval.m01.c03
module: eval.m01
guide: llm-evaluation-observability
title: Offline Evaluation, Online Evaluation and Monitoring
language: en
kind: architecture
level: foundational
status: editorial-draft-offline-lab-verified
version: 1.2.0
pedagogical_sessions: 3
read_minutes_estimate: 45
practice_minutes_estimate: 45
priority: core
prerequisites:
- eval.m01.c02
source_topics:
- EVAL-02
source_coverage: gap
learning_objectives:
- Explain and contrast the evidence requirements, methods and limits of Offline Evaluation, Online Evaluation and
  Monitoring.
- Implement the chapter's deterministic evidence or metric contract on a frozen synthetic fixture.
- Interpret a positive and negative case, including an explicit limitation and a failure decision.
- Defend a testable adoption, monitoring or release policy and name the further validation required.
lab_path: ../labs/eval.m01.c03/
verification_status: offline-testing-only; external technical and learner review pending
---

# Offline Evaluation, Online Evaluation and Monitoring

> **Engineering question:** When should a quality check run, and what can it observe?

**Volume 02 — LLM Evaluation & Observability · Evaluation Foundations & Quality Contracts**  
**Status:** authored educational draft, with a real offline Python demonstration but no inference from a live LLM.

The task for this chapter is specific: **Differentiate pre-release evaluation, live quality sampling and operational monitoring**. Instead of beginning with a vendor dashboard or an uncalibrated model judge, begin with a **falsifiable contract**. A student should finish the chapter able to reproduce the laboratory result, show an example where the contract fails, and explain what the test cannot establish about a production system.

### Before you start

**Prerequisites:** `eval.m01.c02` (Quality Dimensions: Correctness, Relevance, Faithfulness and Utility). **Source map:** EVAL-02; the approved curriculum describes this topic as `gap` coverage in its original transcripts. The chapter adds new examples and implementation where needed.

### Four observable objectives

1. Explain and contrast the evidence requirements, methods and limits of Offline Evaluation, Online Evaluation and Monitoring.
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

Offline evaluation runs a target system against controlled datasets, usually during development and pre-release. Online evaluation scores selected production runs or interactions, where user intent and correct references may be unknown. Operational monitoring records service behavior such as latency, errors, and resource use. The three surfaces answer different questions.

The distinction matters because product behavior is a chain of decisions, not a single model output. When a team says a change is "better," ask: **better for which task, on which cases, with which reference, under whose authorization and at what operational cost?** This question does not reject probabilistic measurement. It ensures the meaning of a numerical result is narrow enough to be checked by another engineer.

### 1.2 What belongs to the evidence and what belongs to inference?

A release candidate is tested on a versioned support-ticket dataset before deployment. After release, a small consent-appropriate sample of tickets is scored for routing plausibility while aggregate errors and p95 latency are monitored. A drift alert from live output volume is a lead for investigation, not proof that the model became less correct.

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

For each proposed signal, record when it runs, which inputs are available, whether a reviewed reference exists, and whether the result can block deployment. Frozen examples with references are offline tests. Privacy-reviewed sampled responses can receive reference-free online judgments or human review. Time series of latency and token usage belong to monitoring unless enriched with actual quality labels.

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

The companion folder `labs/eval.m01.c03/` is a **standard-library-only** Python project. Its `fixtures/cases.json` file contains invented examples; `labkit.py` implements the topic-specific rule; and `run_lab.py` writes a deterministic report. None of the labs require network access, an API key, a model provider or a GPU. The unit tests verify both good and deliberately invalid cases.

```bash
cd labs/eval.m01.c03
python run_lab.py
python -m unittest discover -s tests -v
```

The programmatic entry point is:

```python
import json
from pathlib import Path
from labkit import run_topic

fixture = json.loads(Path("fixtures/cases.json").read_text())
result = run_topic("offline_online", fixture)
print(json.dumps(result, indent=2, sort_keys=True))
```

**Synthetic case excerpt:**

```json
{
  "description": "Versioned evaluation against frozen cases before release.",
  "id": "before_deploy",
  "kind": "fixed_dataset"
}
```

**Executed result excerpt:**

```json
{
  "classified": {
    "before_deploy": "offline",
    "latency_counter": "monitoring",
    "regression_replay": "offline",
    "traffic_sample": "online_eval"
  },
  "needs_reference": [
    "before_deploy",
    "regression_replay"
  ],
  "runtime_metrics_are_quality": false
}
```

Do not interpret this result as a model benchmark. The evaluator actually ran on known data, but the data itself was authored for teaching. In particular, passing a permission-shaped fixture proves that a conditional check behaves as coded; it is not a penetration test of a deployed identity provider.

### 2.3 Interpreting the measure

**Technical metric or contract:** Coverage by evaluation surface = judged or monitored cases with relevant evidence ÷ eligible cases in that surface; do not mix unknown reference states with confirmed errors.

In reporting, state both numerator and denominator, or the exact decision logic when a ratio is inappropriate. Report sample size and missing labels. A machine-readable result should retain the case IDs that failed so another engineer can reproduce the defect. If a numerical result cannot be computed legitimately, prefer `null`, an explicit exception, or a refusal to make the claim over a convenient default of zero.

### 2.4 A counterexample matters more than a flattering demo

Construct a mutation of the fixture that should violate an invariant. For instance, remove a required field, change the source reference, swap a label, alter authorization scope, or exceed a work limit as appropriate to this chapter. Then explain *why* the implementation must reject or flag it. The lab tests include schema failures and intentionally broken scenarios; read at least one of them before writing your own.

**Check 2 — Implementation:** Run the lab and report the observed output for the first case. Change one field in a copy of the fixture and predict the outcome before running the code. Do not edit the canonical fixture merely to get a better score.

---

## Session 3 — From a score to an engineering decision

### 3.1 Failure modes and negative boundaries

Online samples are selected, sometimes biased, and may lack ground truth. Feedback and clicks can be useful but are not equivalent to reviewed labels. Offline suites can miss distribution shift. Monitoring a successful HTTP 200 cannot tell whether a response was hallucinated.

This chapter is part of the broader evaluation lifecycle, so failure investigation must preserve **scope and provenance**. When a test involves documents or conversations, do not expose the underlying material in publicly shared logs. For synthetic data, keep the exercise intentionally fictional. For a real service, retention, access, consent/legal basis and evaluator permissions need an independent review.

A good report contains a `known limitations` section. It should state whether the evaluator has seen a real model response, whether judgments are human-reviewed, whether the dataset is representative, and whether the output can support any population-level or causal claim. Negative cases should never be deleted simply because they lower the headline score.

### 3.2 Decisions and trade-offs

Use offline gates for known critical behaviors; use live quality sampling for emerging patterns and operational telemetry for service performance. Link them by request and version identifiers without retaining unnecessary user content.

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

**Check 3 — Decision:** Select offline and online evaluation surfaces for a case study. Name at least one reason the synthetic fixture cannot establish generalization or causal benefit.

---

## 4. Applied exercises and review rubric

**Exercise 1 — Reproduce.** Run `run_lab.py` without modifying the fixture, save `results/report.json`, and identify one decisive field in the result. Include the exact chapter ID and source fixture version in your notes.

**Exercise 2 — Falsify.** Create a copy of one example with a failed quality assumption. Explain which invariant should fail and whether the evaluator rejects it, reports a failure, or marks it unjudged. Add a test; do not alter the frozen reference set to hide a regression.

**Exercise 3 — Compare.** Propose a baseline and a candidate that change exactly one intended factor. Decide which cases need independent labels, which effects would be measurable, and which causal claims would still be unsupported.

**Exercise 4 — Operationalize.** Propose privacy-safe telemetry, an escalation owner, a release veto, and a rollback trigger appropriate to **Offline Evaluation, Online Evaluation and Monitoring**. Explain how the policy differs from an arbitrary average-score threshold.

**Exit rubric (100 points):** concept distinctions 20; reproducible lab 25; negative tests and limitations 25; case-level analysis 15; operational decision and documentation 15. Scores do not override data-access failures. Keep the lab reports and tests with the work you submit.

## 5. Knowledge checks and model answers

**Q1. What exactly did the laboratory establish?** It established that the specified deterministic evaluator produced the reported results from the declared, fictional input records. It did not test a live LLM, unknown source truth or a production service.

**Q2. When should a result be unjudged rather than scored zero?** When the required authoritative reference or approved review is missing. Zero is a valid bad score only when a rubric defines it and the case is actually judged.

**Q3. Can an impressive average compensate for a confirmed critical access-control failure?** No, if the published acceptance policy treats that boundary as a veto. The risk decision must remain independent of the aggregate statistic.

**Q4. What further evidence would justify rolling the technique into production?** Realistic, reviewed examples; an independent evaluator agreement check where needed; negative and boundary tests; versioned runs; trustworthy privacy controls; and operational validation on the target application.

## 6. Summary and next step

**Key takeaway:** Differentiate pre-release evaluation, live quality sampling and operational monitoring. The lab supplies a reproducible starting point, not a universal benchmark. Your goal is to construct claims that are narrow enough to be true, supported enough to be reviewed, and actionable enough to guide an engineering change.

**Next chapter:** `eval.m01.c04` — Task Contracts, Rubrics and Acceptance Criteria.

## 7. Sources and verification boundaries

**Curriculum:** `career-forge-llm-evaluation-curriculum-v1.json`, approved chapter ID/title, outcome, assessment and source coverage. **Source-derived from supplied transcripts:** The curriculum marks these topic areas as gaps in the three supplied transcripts. The material below is an original technical expansion based on primary references and executable educational fixtures. No claim is made that the transcripts explicitly teach the method.

**Primary technical reading (checked 2026-11-28):**

- [LangSmith: Evaluation types](https://docs.langchain.com/langsmith/evaluation-types) — Offline and online evaluator surfaces; compare across versions.

**Editorial material:** the fixture, numerical decisions, case-specific examples, questions, rubric, lab code and release decisions are original educational additions. The guide does not claim a real provider test or human learner validation. SDK examples are deliberately vendor-neutral; official API shapes and pricing must be reconfirmed when students implement live integrations.
