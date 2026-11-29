---
id: ft.m02.c01
module: ft.m02
title: "Continued Pretraining vs Instruction Tuning: Choosing the Data Objective"
guide: fine-tuning-alignment
version: 1.2.0
status: editorial-draft-technically-tested-offline
level: foundational
kind: architecture
priority: core
language: en
source_topics: ["FT-05", "FT-01"]
source_coverage: supported
lab_path: ../labs/ft.m02.c01/
reading_sessions: 3
reading_session_guideline_minutes: 15-25
publication_approved: false
---

# Continued Pretraining vs Instruction Tuning: Choosing the Data Objective

> **Engineering question:** When should raw domain text be trained on, and when should instruction-response examples be prepared?

Document what the training objective sees, where examples come from, and what cannot be used. This is Chapter 5 of the 30-chapter **Fine-Tuning & Alignment** learning path. The emphasis is not on making a training notebook run once, but on explaining what the intervention changes, what evidence would confirm it worked, and what failure would stop a release.

## Observable learning objectives

1. Explain and distinguish the mechanisms in continued pretraining vs instruction tuning: choosing the data objective, including their limits.
2. Separate domain-adaptive continued pretraining from SFT and state why no intermediate adaptation is obligatory.
3. Execute the chapter-specific offline experiment and inspect its recorded evidence and failure cases.
4. Write a concise acceptance/rollback decision with baseline, provenance, and one unresolved risk.

**Prerequisites:** shared Python, HTTP/JSON and model-inference essentials.  
**Assessment evidence:** Recast one fictional domain corpus into two different dataset objectives and compare costs/risks.  
**Practical checkpoint:** Versioned, rights-cleared synthetic dataset and leakage audit.

## Guided study route

| Session | Focus | Reading time estimate |
|---|---|---:|
| 1 | Mechanism, purpose and alternative methods | ~15–20 min |
| 2 | Computation, schema and reproducible lab | ~15–20 min |
| 3 | Evaluation, failure analysis and architecture decision | ~15–20 min |

These are pacing suggestions, **not measured reading times**. Lab and exercise time is additional. The full scope remains unchanged.

---

## Session 1 — The mechanism and the decision it changes

### 1. Define the objective before choosing an implementation

Domain-adaptive continued pretraining and instruction tuning optimize different targets. In the former, domain text becomes next-token examples. In SFT, the dataset defines the behavior to elicit for a prompt or conversation. A document collection is not automatically a valid set of instruction examples. Turning each paragraph into a generic question and copying its contents as the answer can create shallow, contaminated or unauthorized training data.

A fictional schema manual can support continued pretraining if the model lacks the domain's terminology and the experiment justifies the cost. Alternatively, a small dataset of reviewed `error code → recommended diagnostic step` examples can support SFT. Both should be compared with retrieval over the original manual; neither is mandatory simply because the data are technical.

### 2. Establish the baseline and the artifact boundary

Before changing model parameters, identify the actual user task and the simplest solution to compare. Write down the expected output format, exact source revision and what is allowed to be retained. If this is a training objective, define which input positions contribute to loss and how success will be measured on data that were not used for training. If it is a serving or governance objective, define which artifact version and access policy applies. This *baseline-first* discipline prevents a numerical improvement from being misrepresented as better service quality.

For the fictional **Evidence-Based Domain Response Adapter** used throughout this volume, examples concern technical API support reports, incident routing and structured response summaries. No real customer tickets or proprietary documentation are bundled. A label in a synthetic fixture expresses what this exercise expects; it does not establish a real company's operational truth. The frozen holdout and its judgment rules are separate from all training choices.

The training decision is conditional. Revisit prompting, RAG and authoritative APIs when the failure concerns knowledge freshness or an external action. Weight adaptation is most plausible when repeatable behavior remains inadequate after cheaper alternatives and there are rights-cleared, representative examples available. The argument must be supported by a controlled trial; choosing a tool or technique is never the same as observing an improvement.

### 3. Trace one failure to the correct layer

| Observation | Candidate interpretation | Verification required |
|---|---|---|
| The model formats an answer incorrectly | Loss mask, chat template or supervised examples may be wrong | Inspect serialized training batch and held-out formatting cases |
| The system cites an obsolete runbook | Source freshness or retrieval lifecycle is stale | Compare source/index revision and authorization policy |
| Training loss decreases | The optimizer fit the supervised examples better | Compare frozen validation and test outcomes; check regressions |
| Adapter weights can be loaded | Tensor and artifact contracts may be compatible | Evaluate behavior, base revision and serving environment |
| Preference score increases | Relative model preferences may have shifted | Inspect independent factuality, refusal and task rubrics |

**Session 1 retrieval check:** Restate the central engineering question in terms of *input*, *intervention*, *observable evidence*, and *possible negative consequence*. Name a cheaper alternative and explain when it should be tried first.

---

## Session 2 — Implementation contract and executable worked example

### 4. Keep assumptions visible

The lab marks whether a data format matches a stated objective. It does not assert which objective will win. The interesting failure case is a pair of instruction-response records mislabeled as raw domain text: the model may learn to complete snippets rather than follow the intended API support task.

The laboratory deliberately operates without a neural training run. This distinction is essential: an accurate hand calculation of DPO loss is not a DPO-trained model; a LoRA matrix update is not backpropagation into an adapter; a resource estimate is not measured GPU peak memory; a model-card flag is not a verified license. Such exercises are valuable because their outputs can be inspected line by line. They become misleading only when presented as benchmarks that were never executed.

All chapter labs are independent and use the Python standard library. They include bounded or malformed-input cases so students can prove failure handling instead of stopping at a single happy path. Numeric outputs are rounded explicitly where needed, and every test case names the expectation on the same frozen fixture. The source distribution and reference labels are versioned as part of the archive.

### 5. Chapter-specific algorithm (executable in the lab)

The following `core.py` implementation is included in `labs/ft.m02.c01/`. It demonstrates this chapter's narrow computational contract. It does **not** train or invoke an LLM.

```python
"""Offline pedagogical computation. Not a model training run.

No external dependencies, network calls, GPUs, or LLM inference.
"""
from __future__ import annotations
import math

def evaluate(p):
    task=p['task']; objective=p['objective'];format=p['format']
    plans={'domain_continuation':('next_token','raw_documents'),'instruction_behavior':('supervised_response','prompt_completion')}
    if task not in plans:raise ValueError('Unknown task')
    obj,fmt=plans[task]
    return {'compatible':(objective,format)==(obj,fmt),'requires_domain_continuation':False,'target':obj}
```

**Worked input:** `raw text`

```json
{
  "task": "domain_continuation",
  "objective": "next_token",
  "format": "raw_documents"
}
```

**Expected result from the offline lab:**

```json
{
  "compatible": true,
  "requires_domain_continuation": false,
  "target": "next_token"
}
```

This is a calculated result for the example data, not measured performance on unseen language-model prompts. When building a full training path, reproduce the corresponding operation with an actual checkpoint and version-pinned framework and independently compare its behavior on held-out cases.

### 6. Reproduce the artifact

From the chapter's lab folder:

```bash
python run_lab.py
python -m unittest discover -s tests -q
```

The runner writes `results/report.json`. A failing schema or invalid configuration should raise `ValueError` in a controlled fixture. Check the test count in the manifest rather than assuming that a screenshot of a successful command constitutes a quality evaluation. Student modifications should keep the original frozen cases unchanged and add clearly named cases separately.

**Session 2 retrieval check:** Explain why the worked example returns its result, identify every input field that influences it, and state at least one capability that the implementation explicitly **does not** test.

---

## Session 3 — Evaluation, deployment limits and decision record

### 7. What would establish a genuine improvement?

Start with the user-visible outcome and work backward to a testable criterion. Include a no-training baseline, then any training variant, using the same legal source scope and held-out dataset. When comparing models, keep decoding conditions, prompts, retrieval context and output parsing consistent. Measure errors per slice rather than collapsing everything into a single aggregate number. If critical security, rights, privacy, or unauthorized data-use checks fail, an average accuracy gain cannot waive them.

In an optional applied training exercise, keep an immutable experiment manifest: model base ID/revision, tokenizer/template, data source and rights card, split checksums, seed, framework and versions, training settings, actual device, peak memory, number of steps, output artifact checksums, and paired evaluation results. Absence of a field should appear as **unknown** or **not measured**, never a guessed zero. Do not quote a vendor speedup as universal; measure it on the hardware and dataset used.

For tasks with alternative acceptable outputs, exact string matching can be an inappropriate judge. Expert annotation, structured task rubrics or calibrated model graders are possible, but their reference-quality limits must be stated. Conversely, when a JSON schema or code-value contract is strict, deterministic checks may be the most direct acceptance test. Choose the evaluator based on the observable requirement, not convenience.

### 8. Failure modes and controls

- **Misleading success signal.** A runnable script, clean JSON or a lower loss is evidence only for that narrow check; it does not prove the intended user behavior.
- **Unclear provenance.** If the original source, label reviewer, tokenizer or model revision is unknown, conclusions cannot be reproduced or audited.
- **Unmeasured boundary.** If permissions, rights, numerical assumptions or time/cost budgets are left outside the experiment, the result is conditional, not production-ready.

**Chapter-specific failure analysis:** Recast one fictional domain corpus into two different dataset objectives and compare costs/risks. This evidence should include one failure case where a technically valid artifact is not sufficient proof of task improvement. If the artifact can expose or derive from data without training rights, its release must be blocked. A missing holdout, a changed reference set, or a mismatch between base checkpoint and adapter should invalidate conclusions rather than be silently waived.

### 9. Architecture decision record (ADR)

Record the decision using the following fields:

| Field | Required statement |
|---|---|
| Task | The precise output behavior and source of authority |
| Baseline | Simplest model/prompt/RAG/tool solution and measured result |
| Candidate | Which parameters, data objective or runtime artifact would change |
| Evidence | Frozen dataset, graders, regressions, uncertainty and test provenance |
| Constraints | Model/data rights, privacy, hardware and cost limits |
| Safety | Conditions requiring abstention, human review or blocked release |
| Rollback | Exact previous revision and method to restore it |

The ADR should justify **why this method is suitable for the target task**, not why the method is popular. The module checkpoint uses the same decision discipline so later chapters can be compared without retrospective changes to success criteria.

### 10. Applied exercises and assessment

1. **Explain.** Recast one fictional domain corpus into two different dataset objectives and compare costs/risks. Use the source-derived terminology and contrast it with a simpler alternative. Name the expected artifact and the acceptance criterion.
2. **Reproduce.** Run the chapter lab and inspect `results/report.json`. Select a passing case, trace the calculation or decision, then create one new boundary case. Keep the original cases unchanged and report any failed assertion rather than editing the expected result to make tests green.
3. **Challenge.** Propose a scenario where this chapter's mechanism would produce a technically valid result that is misleading or incomplete. Specify the independent evidence needed to detect it and one reason to stop, revert, or ask for human review.
4. **Decide.** Write a one-page ADR comparing this method with at least one lower-complexity baseline. State what you measured, what remains unmeasured, and who must authorize a production rollout.

**Assessment rubric (10 points):** mechanism accuracy (3), reproducible fixture and negative test (3), evidence/limitations (2), defended architecture decision (2). Passing a test suite is necessary for the coding portion but not sufficient for the conceptual grade.

### 11. Knowledge check

- Why does a successful offline calculation not establish improvement of a real model?
- What is the precise source or evaluation artifact you would need to trust this result?
- Which failure in the decision table would make a production rollout unacceptable?
- How would you compare the proposed approach with an unchanged baseline on the same holdout?

**Session 3 retrieval check:** State a go/no-go recommendation and defend it with one passing result, one potential regression and one explicitly unverified assumption.

---

## Source provenance and further reading

**Source-derived framing.** The transcript introduces the topic. Mathematics, runnable examples and operational controls are separately interpreted and checked; transcript demonstrations are not treated as verified benchmark results.

**Course source reference:** `LLM-Fine-Tuning-Course.txt`; original syllabus topics: FT-05 (LLM-Fine-Tuning-Course.txt | 17:55 | L140); FT-01 (LLM-Fine-Tuning-Course.txt | 24:14 | L188). Topic/anchor mapping comes from the authored syllabus; the transcript does not certify the correctness of current library APIs or model benchmarks. No original video text is reproduced verbatim.

**Primary technical documents** (reviewed November 2026; implementation-specific APIs must be pinned in a real GPU trial):

- [Hugging Face TRL Dataset Formats](https://huggingface.co/docs/trl/dataset_formats)

The chapter, mathematical exercise, decision rubric and synthetic fixtures are **original teaching additions**, not demonstrations performed in the original recording. Source coverage can be partial or absent for governance, leakage, holdout evaluation, and production release topics. This is documented rather than filled in silently.

## Closing summary and next step

- The question is not merely whether continued pretraining vs instruction tuning: choosing the data objective can be implemented; it is whether the chosen task and data objective warrant that implementation.
- Source provenance, rights, data splits, version compatibility and task-level evaluation are non-negotiable release evidence.
- The lab verifies the narrow computation stated in `core.py`; it cannot claim neural convergence, improved safety or real serving throughput without a separate test.
- **Module checkpoint:** Versioned, rights-cleared synthetic dataset and leakage audit. Move forward only when you can explain a failure and justify a baseline-versus-candidate comparison.

**Next:** Continue to `ft.m02.c02`.
