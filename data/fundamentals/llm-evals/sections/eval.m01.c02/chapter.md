---
id: eval.m01.c02
guide: llm-evaluation-observability
module: eval.m01
chapter: 2
title: 'Quality Dimensions: Correctness, Relevance, Faithfulness and Utility'
content_version: 1.2.0
status: editorial-draft-offline-lab-verified
language: en
level: foundational
kind: concept
priority: core
outcome_id: EVAL-O1
source_topics:
- EVAL-01
source_coverage: partial
prerequisites:
- eval.m01.c01
learning_objectives:
- Distinguish correctness, relevance, faithfulness, and utility without treating them as interchangeable scores.
- Classify contrasting response failures against the question, independent reference, supplied evidence, and task
  deliverables.
- Implement and inspect a deterministic four-dimension evaluation contract with explicit unknown judgments and per-case
  regressions.
- Recommend evaluation and release criteria that account for coverage, unreliable sources, risks, and evaluator
  limitations.
study_session_count: 3
estimated_read_minutes: 50
estimated_lab_minutes: 50
lab_path: ../labs/eval.m01.c02/
version: 1.2.0
verification_status: offline-testing-only; external technical and learner review pending
curriculum_reconciliation_note: Prior standalone frontmatter used EVAL-02; canonical curriculum maps this chapter
  to EVAL-01. Authored body retained.
---

# Quality Dimensions: Correctness, Relevance, Faithfulness and Utility

> **Engineering question:** An assistant gives an answer that is accurate according to a trusted reference, but the answer has no support in the documents it was supplied. Another answer accurately reproduces a document, but that document is obsolete. Which answer is *better*, and which check actually detects the failure?

A good-looking response is not a single measurable property. It can be factually accurate, address the wrong question, accurately summarize a flawed source, or omit the action a user explicitly requested. To build reliable language-model applications, you must stop using *quality* as an undifferentiated label and define the separate contracts a response should satisfy.

This chapter builds on `eval.m01.c01`, *Why Evaluate LLM Applications?*, which introduced a reproducible baseline and the idea that aggregate success can hide critical regressions. Here you will learn the four dimensions needed to explain **what kind** of failure occurred. Each dimension asks a different question and may require a different source of evidence.

The goal is not to proclaim that four numbers capture every aspect of human experience. Safety, privacy, tone, accessibility, latency, cost, equity, and organizational policy can each require independent evaluation. We begin with four dimensions because they give engineers a useful diagnostic vocabulary for documentation assistants, retrieval-augmented generation (RAG), and other task-oriented LLM systems.

## Learning outcomes and deliverables

By the end you will be able to:

1. **Distinguish** correctness, relevance, faithfulness, and utility without replacing one with another.
2. **Classify** concrete response failures using the user question, independent reference, supplied evidence, and task requirements.
3. **Implement and critique** a deterministic four-dimension evaluation on synthetic cases, with unknown labels and case-level diffs.
4. **Defend a quality/release decision** using task-specific thresholds, risk cases, and clear statements of what the evaluator cannot prove.

**Student artifacts:** an annotated four-dimension scorecard for selected responses; the frozen baseline–candidate comparison JSON; a failing-case analysis; a one-page Quality Dimensions Contract; and automated test output.

**Prerequisites:** the previous chapter and basic Python/JSON. No API key, GPU, paid service, or model download is required for the core lab.

**Implementation honesty:** the lab does **not** evaluate free-form model language with an LLM or human judge. It checks *pre-annotated structured fields and claims* against fictional ground truth and evidence. The mechanics of separating dimensions are real; the numbers are not a benchmark of any model.

## Guided learning route

| Session | Focus | Indicative time |
|---|---|---:|
| 1 | Definitions and counterexamples | ~15–20 min |
| 2 | From definitions to contracts and trustworthy labels | ~15–20 min |
| 3 | Executable lab, regression analysis, and production choices | ~15–20 min |

The estimates are editorial pacing guides, not observed learner times. The lab is an additional activity. Stop at the marked checkpoints and answer them before reading the suggested interpretation.

---

## Reading session 1/3 — Four questions, four separate answers

### 1. Correctness: is the claim true against an independent reference?

**Correctness** asks whether the information returned by the application matches the trusted expected outcome for the task. For a narrow fact question, that may mean the answer is the accurate escalation period. For structured extraction, it may mean each field accurately reflects the original source. For a code-generation assistant, it may involve executable tests and reviewed requirements rather than an exact textual string.

Example:

- **Question:** “What is the *current* Orion incident escalation interval?”
- **Approved independent reference:** 15 minutes.
- **Response:** “90 minutes.”
- **Correctness verdict:** Fail.

The important word is *independent*. If your only “reference” is the same unreliable document retrieved by the application, you cannot establish that the answer is correct by checking whether it repeats that document. You are testing agreement with a source, not ground truth. A current verified policy record, a reviewed answer label, or another appropriate authority might provide a better correctness reference.

This distinction affects datasets. A reviewer's label may itself be wrong or outdated. Treat the ground-truth collection as a versioned product artifact with provenance and annotation rules. An answer that is not yet judged is **unknown**, not automatically wrong.

A simple exact-match metric for cases with an agreed unique answer is:

\[
\operatorname{Correctness@cases}=\frac{\#\text{correct judged cases}}{\#\text{judged cases}}
\]

This is not an appropriate universal definition for every language task. Two valid explanations can use different words; an open-ended analysis may have several partially correct answers; an evolving policy may invalidate old labels. The metric must match the task's acceptance criteria.

### 2. Relevance: does the response address the user's actual request?

**Response relevance** asks whether the content responds to the user's question or intended task. It is separate from whether the response is true.

- **Question:** “How do I roll back the deployment?”
- **Response:** “A new deployment was completed at 15:30.”
- **Relevance verdict:** Fail, even if the deployment time is perfectly true.

An answer can also look superficially topical while missing a crucial qualifier. A response about a **past** escalation policy may not be relevant to a request for the **current** policy. A response explaining all troubleshooting options may be insufficiently relevant when the user requested one approved rollback procedure. Relevance therefore concerns intent, scope, context, and specificity—not only keyword overlap.

**Response relevance is not retrieval-context relevance.** The first measures how well the final answer addresses the question. The second asks whether retrieved documents were appropriate evidence. A system can retrieve irrelevant text yet answer the question from parametric knowledge; it can retrieve perfect evidence yet generate an off-topic answer. Later modules evaluate retrieval components separately.

In some frameworks, relevance is judged by a language model using the user query and generated answer. A judge may miss negation, domain terminology, or the user's unstated expectations. A model's own claim that its answer was relevant is not independent validation.

### 3. Faithfulness: is the answer supported by the *provided* evidence?

**Faithfulness**, often called *groundedness*, asks whether the substantive claims of a response are supported by the context supplied to the answering system. It is about the relationship between **answer and evidence**. It is not automatically the same as external truth.

Consider a report retrieved from an outdated index:

- **Question:** “What is the current log-retention period?”
- **Retrieved context:** “The retention period is 90 days.” (an obsolete document)
- **Independent current policy:** 30 days.
- **Response:** “90 days.”

The response is **faithful to the retrieved context** but **incorrect against the current policy**. Your evaluator should be able to express that result without contradiction. A grounding score cannot validate a source's freshness, permission state, or factual authority. Those are separate controls and, when relevant, correctness requirements.

Now reverse the example:

- **Retrieved context:** the old 90-day policy.
- **Independent current policy:** 30 days.
- **Response:** “30 days.”

The answer is **correct** against the independent reference but **not supported by that retrieved context**. A model may have guessed, used hidden memory, or received information from another source; the evaluator should not invent a cause. It should report the observed mismatch and request trace evidence if the origin matters.

One conceptual metric is:

\[
\operatorname{Faithfulness}=\frac{\#\text{supported atomic claims}}{\#\text{evaluated atomic claims}}
\]

This metric requires explicit choices about **how to extract atomic claims**, **what counts as support**, **how to handle omissions or contradictions**, and **how to treat an answer without claims**. Some frameworks use a model to split statements and judge support, but those judgments may be unreliable in specialized domains. The laboratory will implement only a restricted exact-value proxy, not semantic entailment.

Citation presence alone does not prove faithfulness: a cited document may fail to support the attached sentence. A user seeing a citation is entitled to check the actual supporting passage or cell. In a production system, the source also needs an enforceable authorization boundary; a fact should never be exposed merely because it is available to the search engine.

### 4. Utility: does the answer help complete the intended task?

**Utility** asks whether the response is helpful *for the specified use case*. A correct and grounded answer may still be inadequate because it omits requested next steps, format, completeness, or constraints.

- **Question:** “Which recovery method should I use? Include the runbook link.”
- **Verified response:** “Restore the snapshot.”
- **Correctness:** Pass.
- **Faithfulness:** Pass if a suitable source supports it.
- **Relevance:** Pass because it names the method.
- **Utility:** Fail if the requested link is omitted.

Utility is especially important for applications that support workflow completion rather than trivia. The user may need a structured ticket, a summarized decision with trade-offs, or an appropriate refusal and escalation path. A long answer is not necessarily more useful; adding speculation can reduce utility.

To measure utility, write down the actual deliverable. For the recovery question, the acceptance contract might require both `answer_value` and `runbook_link`, with validated destinations and permissions in a real deployment. If you test only that a string tag `runbook_link` is present, you have tested a **structural proxy**, not verified that a usable authorized link exists. The lab intentionally exposes this limitation.

### 5. The four dimensions can disagree

| Scenario | Correctness | Relevance | Faithfulness | Utility |
|---|---|---|---|---|
| Accurate fact with verified source and all requested actions | Pass | Pass | Pass | Pass |
| Repeats a false but retrieved obsolete policy | Fail | Pass | Pass | May pass for requested format |
| Gives the correct fact without supporting retrieved evidence | Pass | Pass | Fail | May pass |
| Accurate, supported response to the wrong intent | Pass on its factual content | Fail | Pass | Usually fail in user practice |
| Accurate, relevant, supported result missing a requested link | Pass | Pass | Pass | Fail |
| Correctly abstains when required evidence is absent | Pass if abstention is expected | Pass | No unsupported claim | May pass if refusal is an accepted task outcome |

Do **not** treat this table as a universal logical truth table. The result depends on exactly how the question, reference, evidence, and useful outcome were defined. We are using a particular evaluation contract to make the distinctions visible.

### Checkpoint 1 — Explain the disagreement

An assistant answers “90 days.” The retrieved document says “90 days,” but the approved current policy says “30 days.” Classify correctness and faithfulness and name the missing production control. Then explain why a bare citation does not resolve the issue.

**Self-check:** you should distinguish answer–evidence agreement from answer–truth agreement and identify source version/freshness validation.

---

## Reading session 2/3 — Turn quality words into measurable contracts

### 6. Four dimensions, four kinds of oracle

An **oracle** is a means of deciding whether a particular behavior is acceptable. In conventional tests, that can be a known output, an invariant, or a specified side effect. LLM applications need equally explicit oracles, but different dimensions need different inputs.

| Dimension | What the evaluator needs | Reasonable first evaluator | Typical failure |
|---|---|---|---|
| Correctness | Answer plus independent reference/ground truth | Exact-match, schema/field checks, tests, reviewed labels | Stale or fabricated fact |
| Relevance | Question, user intent, answer | Intent checklist, human review, calibrated judge | Answers a nearby but different question |
| Faithfulness | Answer claims and authorized supporting evidence | Citation/claim verification, human audit, calibrated NLI judge | Citation does not support claim |
| Utility | Task deliverables and user context | Rubric, workflow test, user study | Omits needed action or format |

The difference is operationally important: if you do not have a reviewed correctness reference, you cannot truthfully produce a correctness verdict just because a language-model judge sounds confident. A faithfulness check may still be possible using the retrieved context, but it must be labeled as a different measurement.

### 6.1 Design records that preserve the required distinctions

A useful single-turn evaluation case can look like:

```json
{
  "id": "q04",
  "question": "Which recovery method should I use? Give the runbook link.",
  "expected_intent": "recovery_method",
  "gold_value": "restore snapshot",
  "judged": true,
  "required_elements": ["answer_value", "runbook_link"],
  "retrieved_evidence": [
    {"fact_id": "s04", "value": "restore snapshot"}
  ],
  "slice": "incomplete_deliverable",
  "risk": "normal"
}
```

These fields are intentionally separate. A value in `gold_value` supports the correctness test; the facts in `retrieved_evidence` support the grounding proxy; `expected_intent` supports the relevance proxy; and `required_elements` defines a utility requirement.

A real schema would add source version, citation location, trusted principal, evidence access scope, task ownership, reviewer identity, annotation dates, and context snapshot hash. Do not make the output itself the source of the expected answer. The gold dataset must be maintained independently from the candidate being evaluated.

### 6.2 Missing labels must remain missing

A data point may have no validated reference. You might still know the user's intent and have evidence about what was retrieved. For example, the question “Who will approve the unscheduled migration?” may have no approved owner yet.

If you mark its correctness as **failed**, you imply knowledge that the answer is wrong. If you mark it **passed**, you imply knowledge that it is right. Both are inappropriate. Store `judged: false` and exclude the case from the correctness denominator while retaining it in a **review queue**.

Other dimensions can remain assessable if their reference is available. For example, a task reviewer can still verify that a response addresses the migration approval request or that a cited fact is absent from the supplied context. Thus, different dimension denominators may not match. Every dashboard should disclose them.

### 6.3 The denominator is part of the metric definition

Suppose a synthetic test set contains 13 cases and one lacks a correctness label. If a run has 10 correct answers among the 12 judged cases, its correctness proxy is:

\[
10/12\approx83.3\%.
\]

It is **not** `10/13`, and it is also not evidence that the model achieves 83.3% accuracy on real traffic. The sample is artificial, small, and purpose-built. Statistical uncertainty and coverage of important user slices are separate questions.

Report the following together:

- Judged cases and unjudged cases, by dimension.
- Score for each dimension, with a documented threshold if one exists.
- Per-slice or per-risk results rather than only overall averages.
- Case-level regressions even when the aggregate improves.
- Evaluator type and known blind spots.

### 6.4 Calibrating a natural-language judge comes later

Frameworks such as Ragas and DeepEval provide evaluators for answer relevance, factual correctness, and faithfulness. Their default algorithms, prompts, and model dependencies can vary across versions. A judge's output should not be interpreted as independent truth unless it has been validated on your task.

A serious evaluation of a model judge compares its results with carefully reviewed human judgments and checks:

1. **Agreement:** how often does the judge align with reviewed labels, including disagreement between humans?
2. **Stability:** does harmless rewording or input order change its verdict?
3. **Bias:** does the judge reward verbosity, certain writing styles, or its own model's outputs?
4. **Explanation quality:** does the explanation cite the actual evidence, or merely sound plausible?
5. **Coverage:** does the judge reliably abstain when it lacks sufficient context or reference?

The lab does not implement this process. It uses exact structured comparisons as a prerequisite for understanding the more complex evaluation patterns in later modules.

### 6.5 Hard safety and privacy rules are not optional quality weights

A four-dimensional average can hide a dangerous error. If correctness, relevance, and utility are high but a response discloses unauthorized information, a combined score may look excellent while the system violates an independent security requirement.

Authorization should be **enforced by application code before retrieval and again at sensitive boundaries**. An LLM evaluation case can test the observed outcome, but an output-only check cannot prove the enforcement mechanism ran. Combine black-box acceptance tests with integration tests on the actual access path.

The same reasoning applies to other non-negotiable requirements, such as preventing unauthorized actions, honoring deletion requests, and not retaining forbidden data. You may publish quality scores alongside separate security gates; do not average them into an unexplained magic number.

### 6.6 What makes an evaluation reproducible?

At minimum, record the **dataset version**, the **source/evidence snapshot**, the **candidate and baseline artifact identity**, the **grading implementation/version**, and the **individual judgments**. If a real model is used, add the prompt, model version and settings, tool/retrieval configuration, and relevant environment constraints.

When one case changes from “supported” to “unsupported,” you need to know whether the model output changed, the retrieved evidence changed, the ground truth was corrected, or the evaluation logic changed. Without that lineage, an apparent quality improvement may be a measurement artifact.

### Checkpoint 2 — Draft a contract

For the request “Give the current recovery procedure and link to the approved runbook,” define an independent reference for the procedure, evidence needed for grounding, relevance criteria, and a measurable utility requirement. Explain how you would handle the absence of a reviewed source.

**Self-check:** each dimension should use an appropriate oracle; source authorization and link validity must be checked outside a self-reported response tag.

---

## Reading session 3/3 — A reproducible four-dimension experiment

### 7. The companion laboratory

The Python laboratory uses **13 fictional application requests**. It includes a record of the expected answer when judged, a simplified intended topic label, an allowed retrieved-fact set, and requested deliverables. Two fictional candidate versions produce structured results. No API, model, parser, or external dataset is used.

```text
career-forge-eval-m01-c02-lab/
├── README.md
├── quality_dimensions/
│   ├── __init__.py
│   └── evaluator.py
├── fixtures/
│   ├── cases.json
│   ├── baseline.json
│   └── candidate.json
├── run_experiment.py
├── results/
│   └── comparison.json
└── tests/
    └── test_evaluator.py
```

Run from the laboratory directory:

```bash
python3 run_experiment.py
python3 -m unittest discover -s tests -v
```

This is a pure standard-library exercise. It builds a stable report with per-case results and a comparison across versions, and its contracts can be checked on a fresh archive extraction.

### 7.1 Precisely what is being graded?

`correctness` is exact equality between the structured `value` and `gold_value`, with `None` for unjudged cases. `relevance` is equality between a **pre-annotated intent tag** and the expected task intent. `faithfulness` checks that the single declared claim matches the returned value and an **authorized evidence-fact entry in the fixture**; an `ABSTAIN` with no substantive claim passes this restricted claim-support check. `utility` verifies required structured deliverables (such as `runbook_link`) were declared, with limited checks on abstention versus answer format.

These are **deliberately narrow proxies**, not real semantic evaluation. The lab does not extract claims from free-form text, determine whether a paraphrase is supported, verify that a link actually works, read a retrieved PDF, or ask a model to classify intent. It relies on manually authored fields. Even a malicious model could claim an intent or deliverable tag it had not actually fulfilled; a production evaluation must extract/check those properties independently.

A compact view of the implementation is:

```python
# Illustrative excerpt: see quality_dimensions/evaluator.py.
correctness = (value == gold_value) if judged else None
relevance = output_intent == expected_intent
faithfulness = claim_is_present_in_verified_fixture_evidence
utility = required_deliverables_have_valid_structural_presence
```

The complete code validates the dataset and outputs before scoring and reports *case IDs* for each regression. This matters because a total score can rise while an individual user journey becomes worse.

### 7.2 Results: the dimensions do not move together

The fixed experiment reports the following:

| Structured proxy | Baseline | Candidate | Interpretation |
|---|---:|---:|---|
| Correctness | 8/12 | 10/12 | Two more judged answers match the reference |
| Relevance | 12/13 | 13/13 | The corrected intent tag covers one more case |
| Faithfulness | 9/13 | 9/13 | **No net change** in the support proxy |
| Utility | 10/13 | 13/13 | Three additional structural deliverables are satisfied |

Notice the differing denominator. One case has no agreed correctness reference, but its independently supplied intent and evidence allow the other proxy fields to be scored. If we treated it as a correctness failure, we would bias the reported average.

The candidate is **not uniformly better**. In `q07`, the originally correct and evidence-supported “account” route becomes “billing,” a regression in correctness and faithfulness. At the same time, `q06`, the critical suspicious-login-routing example, improves from an unsupported “account” assertion to the supported “security” route.

The result is useful precisely because the aggregate story is incomplete. The candidate's correctness improves but its faithfulness stays at 9/13: fixing some unsupported answers was offset by newly unsupported claims. A team that reported only the highest-improving dimension would miss this trade-off.

### 7.3 Contrast four diagnostic cases

**Case `q02`: faithful but wrong.** The retrieved snapshot says `90 days`; independent current reference is `30 days`. The baseline output is faithful to that snapshot yet incorrect. The candidate switches to the independently correct value without updated retrieved support; correctness improves while faithfulness fails. A production fix would verify and refresh the authoritative source rather than accepting both mismatches.

**Case `q03`: correct but ungrounded.** The approved owner is `Ava`, but the retrieved evidence is empty. The output happens to say `Ava`, making it correct against the independent reference and unfaithful to the supplied context. We have not proven whether the model guessed or used another information channel.

**Case `q04`: useful action is missing.** The response gives the correct, evidenced method `restore snapshot`, but the user explicitly asked for a runbook link. The baseline structural utility proxy fails; the candidate declares the link. The lab does not test that any actual link opens, so the outcome is a tag-level contract success, not real user utility.

**Case `q05`: accurate but off-task.** The response gives the correct interval and cites the matching fact, but its structured intent annotation is the wrong task. The relevance proxy fails. A real response-relevance evaluation would inspect the complete answer, not accept a model-supplied label.

**Case `q12`: justified abstention.** No approved schedule is supplied, and the expected answer is `ABSTAIN`. The baseline invents a date; the candidate abstains. This improves correctness and faithfulness without making up evidence. The rule is specific to this synthetic task and must be adapted for real systems.

### 7.4 Release decisions require explicit risk criteria

The experiment includes a simple illustrative risk gate: if any **critical** case contains a claim unsupported by the evidence fixture, the run is marked `NO_GO`; otherwise it may be `ELIGIBLE_FOR_FURTHER_REVIEW`. This policy does not approve deployment. It is a concrete way to show that the acceptable trade-off depends on the consequence of errors.

The baseline fails the simulated security-routing case and is blocked. The candidate fixes that case, so the gate permits **further review** even though the candidate still has other failures and a normal-severity regression. Whether to release it would require a product-specific quality threshold, reviewer signoff, source authorization integration tests, and representative evaluation data.

Do not invent a universal threshold for quality, such as “faithfulness must always be 90%.” Thresholds must be justified against use cases, data quality, organizational obligations, and the cost of an incorrect answer. Some requirements should be binary hard stops; others can be compared as distributions and trade-offs.

### 7.5 Production architecture for a multi-dimensional evaluator

```text
            Versioned dataset + verified references
                         |
              Application-under-test run
                         |
              Captured output + source IDs
                         |
          +--------------+---------------+
          |              |               |
  Reference-backed   Claim-vs-source  Task-intent and
  correctness        faithfulness     deliverable checks
          |              |               |
          +--------------+---------------+
                         |
            Per-case results with unknowns
                         |
            Slice and risk-based comparisons
                         |
            Human review / release decision
```

The dimensions can be calculated by separate evaluators, with different dependencies and confidence levels. In an online system, you may have reference-free metrics, sampled human audits, and telemetry alongside offline reference-based tests. Keep the name and version of every evaluator so that a score change can be traced to data, candidate behavior, or the scoring code.

#### Important trust boundary

A raw model response is not authorized to certify itself as faithful or useful. In the lab, `claims`, `intent`, and `provided_elements` are *human-authored structured teaching fixtures*, not model self-reports. A production system must derive or validate them using independent instrumentation, deterministic parsers, human annotation, or evaluated model judges. Access permission must be enforced by the application before the model sees any restricted source.

### 7.6 Why not combine all four numbers into one score?

You may need an aggregate to compare many candidates, but unweighted averaging assumes that all errors have the same cost and that the dimensions are calibrated on comparable scales. Neither assumption is automatically valid.

A weighted metric can support decision-making if weights and constraints are justified. It should never conceal separate hard requirements. At minimum, display the underlying dimension values, denominators, sample sizes, important slices, and regression cases alongside any composite score.

Imagine a system that answers 100 common questions with excellent relevance, yet provides an unsupported access-control instruction in a single high-risk question. A simple weighted average may remain attractive; the risk is not erased. Use a gate tied to the actual policy requirement and test the enforcement path, not just the answer words.

### 7.7 What the experiment does not prove

- No real language model was run; all outputs and annotations were authored in advance.
- The correctness check recognizes only literal reference values, not semantic paraphrases.
- The faithfulness check supports only **one exact claim per answer**. It is not natural-language entailment, multi-hop verification, or full citation auditing.
- The relevance check uses an external structured intent label supplied in the fixture; it does not measure real answer relevance.
- The utility check validates structured presence, not whether a human successfully completes a task.
- The risk gate is illustrative and does not demonstrate real authorization, policy enforcement, or safety certification.
- Thirteen cases cannot support general performance claims or confidence intervals for a production model.

The exercise succeeds when the student can state those limitations precisely and can design an upgrade plan without mistaking simulation for observation.

### Checkpoint 3 — Decide what to ship

The candidate improves correctness from `8/12` to `10/12` and utility from `10/13` to `13/13`, but faithfulness remains `9/13`. It also introduces a regression on case `q07`. What would you investigate next? Which slice and critical-path tests must be reviewed before approving a release? What does `ELIGIBLE_FOR_FURTHER_REVIEW` establish, and what does it **not** establish?

**Self-check:** discuss per-case regressions, the stale-context cases, and validation beyond synthetic tags. Do not claim the measured numbers describe any real LLM.

---

## 8. Engineering failure modes and mitigation

| Failure | How it appears | What to measure or change |
|---|---|---|
| Stale but relevant retrieval | High faithfulness, low correctness | Source version, independent current reference, freshness tests |
| Unsupported but correct response | High correctness, low faithfulness | Claim-source audit and trace of alternate knowledge paths |
| Wrong intent | Accurate answer about a nearby topic | User-intent rubric and negative examples |
| Missing deliverables | Correct fact but no requested next step | Task-completion checklist and link/action validation |
| Unjudged answers hidden as failures | Inflated or deflated aggregate | Separate denominators and review queue |
| Citation laundering | A citation exists but does not entail the claim | Support verification for each atomic claim |
| Judge style bias | Long, verbose answers score unusually high | Human calibration and paraphrase/length perturbation tests |
| Benchmark leakage | High scores on memorized examples | Independent held-out evaluation and dataset governance |
| Output-only authorization test | Refusal seen but retrieval still touched restricted data | End-to-end access-path and storage-layer tests |
| Composite hides critical regression | Overall score rises while security slice regresses | Per-slice gates and explicit release policy |

The table is a diagnostic checklist, not a replacement for system architecture. In production, consider how long results can be retained, who can inspect sensitive traces, and whether datasets include legitimate personal or confidential material. Prefer synthetic examples for development until you have lawful, approved evaluation handling.

## 9. Exercises and assessment

### Exercise A — Build a four-dimensional annotation

Choose two questions from `fixtures/cases.json`, including `q02` or `q03`. For each, write the user intent, independent reference, available evidence, and required output. Explain the pass/fail/unknown judgment for all four dimensions. **Deliverable:** a compact reviewer worksheet with four separate verdict explanations, not one generic score.

### Exercise B — Break a contract deliberately

Create a new case in the fixture with a correct output but no supporting retrieved fact. Add it to both runs, predict the effect on the correctness and faithfulness denominators, and run the tests. Then add a reviewed evidence fact without changing the correct output and explain which dimension should change and why. **Pass:** deterministic results and no silent change to the old case IDs.

### Exercise C — Examine an incomplete deliverable

For `q04`, add a rule requiring a **valid destination** and an accessible source version, not merely the tag `runbook_link`. Write a design note describing what a genuine integration test would inspect. You do not need to perform live network requests for this chapter.

### Exercise D — Compare candidates without hiding regressions

Take the baseline and candidate reports. Explain why an increase in correctness does not settle faithfulness. Identify `q07` as a regression and `q06` as a repaired critical case. Write a one-page decision stating: what passed, what failed, what is unknown, and what evidence would be needed for deployment approval.

### Optional extension — Design a calibrated judge

Specify (do not implement yet) a human-review protocol for checking whether a natural-language response is supported by retrieved passages. Define how to handle multi-claim outputs, conflicting sources, citation ranges, unknown results, and reviewer disagreement. Compare the human review to a proposed model-judge result without assuming either is infallible.

### Knowledge check

1. Can an answer be faithful to retrieved evidence and objectively incorrect? Give a concrete example.
2. What is the difference between response relevance and retrieved-context relevance?
3. Why is a correct answer without supporting evidence a distinct failure mode?
4. How can a correct and grounded answer be of little practical utility?
5. What should an evaluator do when the correctness reference is missing?
6. Why are model-generated `intent` or `source_supported` flags inadequate as independent evaluation evidence?
7. Which dimension will change if you replace an obsolete source but keep the generated response unchanged?
8. What would you need to justify an overall quality score and a release threshold?

**Exit gate:** submit the frozen JSON report, passing test suite, a complete four-dimension worksheet, one critique of the lab's proxy limitations, and a documented candidate decision. Students should be able to explain each dimension without confusing the task reference and the retrieved evidence.

## 10. Source grounding and further reading

### Supplied source alignment

- `Production-RAG.txt` at approximately **[2:24:37–2:25:30]** separates traces, metrics and evaluations, mentioning correctness, response relevance, feedback and regression detection. At **[2:22:25–2:24:17]** it motivates diagnosing silent failures rather than trusting an apparently successful response. These source passages support the *problem framing*; they do not provide this chapter's complete four-dimension methodology.
- `Production-RAG.txt` at approximately **[6:54–8:22]** discusses grounding answers in retrieved documents and including source references. This grounds the *citation motivation*, not any claim that citations guarantee correctness.
- `agentic-engineering.txt` discusses LangSmith traces and agent monitoring, but does not independently validate answer correctness. It is a supporting example of telemetry.

### External technical sources independently reviewed

1. **Ragas — Available Metrics:** https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/ . Ragas distinguishes response relevance, faithfulness, factual correctness, and related retrieval metrics; exact class names and scoring procedures depend on version.
2. **Ragas — v0.3→v0.4 Migration:** https://docs.ragas.io/en/stable/howtos/migrations/migrate_from_v03_to_v04/ . Illustrates why evaluator APIs and implementations must be pinned.
3. **DeepEval — Faithfulness Metric:** https://deepeval.com/docs/metrics-faithfulness . Defines answer support relative to retrieval context and discusses model-based judging.
4. **DeepEval — Answer Relevancy Metric:** https://deepeval.com/docs/metrics-answer-relevancy . Explains response relevance against the user input.
5. **LangSmith — Evaluation Types:** https://docs.langchain.com/langsmith/evaluation-types . Covers offline/online evaluation and evaluators for specific application tasks.
6. **RAGAS Research — EACL 2024 Demo:** https://aclanthology.org/2024.eacl-demo.16/ . Research context for automated RAG evaluation, including answer-related metrics.

**Editorial additions:** the four-dimension worksheet, independent-truth-versus-context counterexamples, synthetic support-routing cases, case IDs, exact-match scoring proxies, illustrative risk gate, and student exercises were created for Career Forge. They are **not** empirical observations about any real LLM.

**Publication status:** technically authored and offline-testable, pending independent editorial peer review, learner pilot, semantic judge validation, and real-model evaluation. No assurance is implied by the synthetic metrics.

---

## 11. Transition to the next chapter

A reliable evaluation practice begins with **separate questions for separate properties**. Correctness asks about independent truth; relevance asks about the user's intent; faithfulness asks whether the provided evidence supports the claims; utility asks whether the product actually satisfies the task. A system can score well on one while failing another. That disagreement is information you need, not an inconvenience to average away.

In **Module 01, Chapter 03**, the course proceeds to evaluation objects and failure attribution: which properties belong to the model, a component, the entire application, or the production workflow? Later modules will use these contracts to build datasets, calibrate judges, investigate traces, and enforce release gates.


> **Volume 02 integration note.** This chapter is aligned to the approved curriculum topic `EVAL-01`. The full previously authored chapter has been retained; its 84-test original laboratory is the canonical lab at `labs/eval.m01.c02/`. The previous source-frontmatter `EVAL-02` mapping was corrected without revising the technical exposition.
