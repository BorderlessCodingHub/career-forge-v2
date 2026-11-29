---
id: rag.m03.c01
guide: production-rag
module: rag.m03
title: RAG Failure Modes and Error Boundaries
subtitle: Find the first observable loss of evidence before changing the model
level: intermediate
kind: case-study
priority: core
estimated_read_minutes: 32
estimated_lab_minutes: 50
prerequisites:
- rag.m02.c05
recommended_background:
- rag.m01.c03
- rag.m01.c04
- rag.m02.c02
- rag.m02.c03
learning_objectives:
- Map source-to-answer pipeline stages and their distinct failure boundaries.
- Find the first recorded loss of labeled evidence using a trace.
- Distinguish that observation from an experimentally established root cause.
- Design controlled diagnostics for retrieval, unsupported claims, and authorization failures.
source_topics:
- RAG-13
source_coverage: supported
verification_status: source-transcript-reviewed-primary-references-reviewed-synthetic-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m03.c01/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m03.c01.zip
source_original_sha256: 159da37e88037538c975493600b003e98ceb16c55e22ef99c8e3113dd7169ad4
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m03.c01.md
---

# RAG Failure Modes and Error Boundaries

> **Engineering question:** When an answer is wrong, how do you determine whether the evidence was never available, failed to reach the model, or reached the model and was used incorrectly?

Your first end-to-end RAG baseline works. It can load a corpus, persist representations, retrieve authorized passages, assemble context and return an answer with a source identifier. But production bugs rarely announce which component is responsible. The interface simply shows a plausible sentence that happens to be wrong.

A user asks: **“What is the approved recovery procedure for Service Atlas after a database connection failure?”** Your assistant recommends waiting for the network to recover. The official runbook says to restore the database connection and validate an explicit health check. Both answers sound reasonable. Only one is supported by the required source.

You might immediately rewrite the prompt, replace the embedding model, increase `top_k`, or add a reranker. Any of those changes could make the next demonstration look better. None tells you which part of the system failed.

This chapter develops a more disciplined approach: **inspect the journey of evidence through distinct error boundaries, then test the smallest plausible correction**. You will build a deterministic diagnostic harness over annotated synthetic traces. You will not be asked to confuse a passing diagnostic unit test with proof that an LLM is factual.

---

## 1. Learning outcomes and prerequisites

After this chapter, you should be able to:

1. Map source-to-answer pipeline stages and their distinct failure boundaries.
2. Find the first recorded loss of labeled evidence using a trace.
3. Distinguish that observation from an experimentally established root cause.
4. Design controlled diagnostics for retrieval, unsupported claims, and authorization failures.

**Required prerequisite:** `rag.m02.c05 — A Minimal End-to-End RAG Baseline`. This chapter assumes you can read the output of an indexing/query pipeline and understand a labeled relevant document ID. The lab itself only requires Python 3.10 or newer.

**Deliverable:** a 16-case triage report, passing unit tests, three independently explained incident investigations, and one written experiment plan. The next chapter will build better evaluation questions and reference judgments; today we use **provided** labels to study diagnosis.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why the final answer is insufficient → Case study A: a runbook that vanished | ~15 min |
| 2 | Case study B: candidates are good, context is bad → A disciplined debugging playbook | ~15 min |
| 3 | Engineering trade-offs and failure responses → Transition to the next chapter | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Why the final answer is insufficient

> **Reading session 1/3 · ~15 min** — Why the final answer is insufficient. Focus on the examples and confirm the stated limitation before continuing.

Consider the same bad sentence appearing in two environments:

**System A:** the official recovery runbook was not indexed. The generator received only an incident summary discussing network recovery. The answer is misleading because the necessary evidence never reached the model.

**System B:** the correct runbook was retrieved, ranked first and included in the prompt. The generator still wrote the wrong recovery step. Retrieval was adequate on this example; answer generation or instruction handling deserves investigation.

From the user interface, the two failures can be indistinguishable. If you only measure response quality, you may know that something is wrong but cannot tell which component to modify.

The useful diagnostic question is not *“Was the final answer good?”* but a series of testable questions:

- Did the relevant source exist in the approved corpus snapshot?
- Did parsing preserve its answer-bearing content?
- Did chunking preserve the necessary evidence together with its meaning?
- Was the relevant chunk included in the published index?
- Did the initial retrieval step consider the relevant chunk?
- Did ranking retain it within the selected `top_k`?
- Did context assembly actually send it to the generator?
- Did the output make only claims supported by that context?
- Were its references valid and sufficient for those particular claims?

Each answer narrows where to inspect. A stage boundary is the point **between two components** where an expected invariant can be checked. A *failure mode* is a pattern that violates one of those invariants.

### 2.1 A boundary-oriented mental model

```text
Trusted reference question + source judgment (evaluation fixture)
                        |
                        v
  SOURCE CORPUS -> PARSING -> CHUNKING -> INDEX SNAPSHOT
                        |           |          |
                        +------ observable source/chunk IDs
                                                |
                                                v
QUESTION -> RETRIEVAL CANDIDATES -> RANKED TOP-K -> CONTEXT PACKING
                                                     |
                                       authorization gate (must pass)
                                                     |
                                                     v
                                                 GENERATION
                                                     |
                                                     v
                                           CLAIMS + CITATIONS
                                                     |
                                           human / evaluator review
```

In a real system, authorization checks should be enforced **before unauthorized content can reach a model**, not merely logged after it has been added to context. The diagram marks the minimum safety boundary for this discussion; the earlier retrieval-scope chapter covers how trusted principal identity and access policy are supplied.

Each box can be instrumented. Trace records may be local JSON for a laboratory, or spans in a production tracing system. The point is not the vendor. The point is the **observability contract**: preserve the evidence IDs, configuration versions and decision outputs needed to reproduce and explain behavior.

## 3. Five common failure patterns from the source material

The supplied *Production RAG* transcript introduces five high-level patterns at approximately **1:33:25–1:34:38**. They are useful teaching categories, but they are **not exhaustive**, and the transcript's claims about a universal percentage of production failures are not supported by a documented dataset. Do not use that percentage as a design assumption or a published benchmark.

| Source pattern | What the transcript highlights | More precise diagnostic question |
|---|---|---|
| Bad chunking | Sentences or explanations split across boundaries | Was the answer-bearing content preserved as a meaningful, indexed unit? |
| Embedding mismatch / semantic drift | Query wording differs from source terminology | Was the relevant item in the candidate set, and did the chosen representation support the query type? |
| Retrieval noise | Relevant items are buried among irrelevant candidates | Was relevant evidence found but ranked outside the context cutoff? |
| Context overflow | Too much information enters the prompt and relevant content is lost or diluted | What was actually assembled and sent, and what was omitted? |
| Hallucination | The model gives an unsupported answer even when context is present | Which specific claim is unsupported by the provided evidence? |

These patterns motivate our laboratory. For engineering diagnosis, however, we need additional boundaries:

**Missing source coverage.** If a required document was never acquired, embeddings and ranking changes cannot recover it. A monitoring alert may need to point to ingestion coverage rather than the retriever.

**Extraction loss.** A PDF can be present in storage but yield empty or incorrect extracted text. Scanned pages without OCR, parser failures and unusual document layout are examples. The model does not automatically know that relevant text was discarded upstream.

**Index staleness.** The source and parsed passage may be correct, but an index snapshot may predate the latest document version or exclude an update. This differs from a relevance-ranking problem.

**Attribution error.** A response can be factually supported by included context yet cite the wrong passage or omit the citation. Conversely, a syntactically valid citation does not prove the cited passage supports the claim.

**Authorization breach.** A document from an unauthorized scope reaching the context is a safety failure even if the answer looks correct and all other ranking metrics are good. Treat this as a blocking incident, not as a relevance tuning issue.

The transcript's broader observation—that bad upstream decisions cascade into downstream bad answers—is valuable. Our refinement is to turn that observation into **checkable contracts**.

## 4. The first-observable-loss method

Suppose a reference reviewer labels `runbook` as a document containing sufficient information for a question. Let:

- \(G\): the set of labeled answer-bearing document IDs for the question;
- \(S_i\): the set of IDs surviving pipeline stage \(i\);
- \(H_i = G \cap S_i\): the labeled evidence still available after that stage.

For a simple **any-one-source-is-sufficient** task, if \(|H_i| > 0\) at one stage but \(|H_{i+1}| = 0\) at the next, that transition is the **first observed loss of answer-bearing evidence**. It is a useful investigation starting point.

This approach has assumptions:

1. A human or trusted test set supplied the gold labels in advance. Our code does not infer document relevance, truth or entailment from the question text.
2. Each set of IDs accurately reflects what that stage processed. Broken telemetry creates false diagnoses.
3. A relevant ID represents sufficient evidence for this simplified question. **Multi-hop questions** may require several distinct passages simultaneously; the any-one-source rule would be too weak and must be replaced by a requirement over evidence sets.
4. Document identity and version have been preserved across stages. A stale passage with the same ID but different content can fool an ID-only analysis.
5. Retrieval candidates, top-k results and final packed context are distinct objects. Calling all three “retrieved documents” hides the boundary that matters.

### 4.1 First loss is not necessarily root cause

Imagine the relevant document appears in the retrieved candidate list but not in the top two positions. Our diagnostic says **ranking boundary**. The underlying cause could be a poorly calibrated reranker, a query rewrite that changed meaning, a score transformation bug, or an outdated corpus whose distractor articles dominate the ranking. All are hypotheses until tested.

Imagine it disappears before retrieval. The observed boundary says **retrieval**. But the cause could be an encoder mismatch, an ineffective query, a language mismatch, an ANN configuration choice, or an incorrectly scoped filter. The boundary is where you first **observe** the problem; root-cause analysis asks **why**.

A safe debugging statement looks like this:

> “The labeled recovery runbook was indexed but absent from the top-20 retrieval candidates in trace `case-061`. Retrieval is the first observed loss. We have not yet established whether the encoder, query formulation, index settings or source metadata caused it.”

That statement is more useful than claiming “the model hallucinated” because the final answer was wrong.

### 4.2 A practical decision tree

```text
Unauthorized document entered context?  -> STOP; investigate access controls
No answer-bearing source in corpus?      -> SOURCE COVERAGE
Source exists, but extracted text lost?  -> EXTRACTION
Extracted text intact, chunks omit it?   -> CHUNKING
Chunk exists, but not published?         -> INDEXING
Indexed, but not returned as candidate?  -> RETRIEVAL
Candidate returned, but not in top-k?    -> RANKING
In top-k, but missing from prompt?       -> CONTEXT ASSEMBLY
In prompt, but answer is unsupported?    -> GENERATION / GROUNDING
Answer supported, wrong citation?        -> ATTRIBUTION
No evidence exists and answer abstains?   -> ACCEPTABLE ABSTENTION
Missing support judgment?                -> HUMAN REVIEW REQUIRED
```

**Important ordering:** a known authorization violation takes priority over quality troubleshooting. A system that leaks restricted context is unsafe regardless of whether its response happens to be accurate.

## 5. Case study A: a runbook that vanished

The source registry contains `runbook`. A user asks for the recovery procedure. The catalog reports the document as present, but the parser output contains only the front page and the table of contents; the recovery checklist lives on a page the extractor skipped.

A misleading incident report might say “Recall@3 was zero, so change the embeddings.” But a better evidence trail is:

| Stage | Labeled runbook survives? |
|---|---|
| Corpus acquisition | Yes |
| Parsing | **No** |
| Chunking | No |
| Indexing | No |
| Retrieval | No |
| Model context | No |

The earliest failed boundary is **extraction**. Reranking cannot promote a document that the system failed to parse.

**Proposed experiment:** compare the original file bytes and page count against extracted text; use an explicit known sentence from the checklist as a parsing fixture; repair extraction; rebuild the index; rerun the *same query and reference set*.

**Acceptance evidence:** the sentence appears in a versioned extracted record, the record is chunked and indexed, and the retrieved result includes its source ID. Do not claim the final model answer is correct merely because this new stage passed.

**Common trap:** a document ID can survive parsing even when the **answer-bearing span** does not. Our synthetic diagnostic uses document IDs as a simplified proxy; a production incident investigation should trace **source ID + revision + chunk ID + offsets or anchors**.


> **Pause & retrieve:** Where did evidence first disappear if it was in candidates but not top-k?

## 6. Case study B: candidates are good, context is bad

> **Reading session 2/3 · ~15 min** — Case study B: candidates are good, context is bad. Focus on the examples and confirm the stated limitation before continuing.

The candidate retriever returns:

1. `runbook` — the answer-bearing recovery procedure;
2. `postmortem` — a related incident history;
3. `policy` — general change-management rules.

A reranker changes the order to:

1. `postmortem`;
2. `policy`;
3. `runbook`.

The application retains only `top_k=2`, so the runbook never reaches the context builder. The first visible evidence loss is **ranking**. Increasing `top_k` to 3 might rescue this one query, but at a cost in tokens and possible context noise. It does not prove that 3 is a good production value.

Now consider a different trace. The runbook is ranked first, but context packing removes it because of a size budget. The first loss is **context assembly**, not retrieval or ranking. Both traces can yield the same wrong final answer and the same top-level user complaint.

**Controlled investigation:** replay the same candidate set; record original ranks, ranker configuration, top-k, selected context IDs and context budget; change exactly one setting at a time. Compare which queries regain their gold evidence and whether unrelated queries regress.

**Question to ask:** does a new ranking strategy consistently improve a labeled evaluation set, or did it merely fix the one example we just examined?

## 7. Case study C: evidence reached the generator

Suppose the runbook is present in the model context and explicitly states the correct recovery sequence. The response nevertheless says, “Restart the entire fleet immediately,” and cites `runbook`.

The marker is well-formed and names a real source. It does **not** make the advice supported. The failure belongs to **generation / grounding**, based on a separately supplied human judgment that the claim is unsupported.

A proper answer audit separates three different checks:

| Question | What it checks | What it does not establish |
|---|---|---|
| Does the cited ID exist in the assembled context? | Citation **reference validity** | The citation supports the claim |
| Is the answer claim supported by the passage? | **Grounding / faithfulness** for the reviewed claim | The passage itself is current and authoritative |
| Is the source correct and applicable? | **Source accuracy, scope and freshness** | That every model statement was appropriately generated |

For this chapter, the laboratory obtains the support judgment from fixtures (`answer.supported`). It does not run a natural-language inference model. The next chapters extend this with reviewed reference cases, retrieval metrics, source-to-claim audits and reproducible experiments.

**Counterfactual:** freeze the exact model context and compare multiple prompting or decoding configurations, ideally with several generations per condition when variability matters. If the claim is still unsupported while the evidence remains present, investigate generation behavior. If the reference judgment turns out to be ambiguous, fix the evaluation dataset before optimizing the model.

### 7.1 Why “tell the model to use only context” is not a guarantee

A system prompt can ask an LLM to base its answer on retrieved evidence and to abstain when information is insufficient. This is useful behavior guidance, **not a proof mechanism**. The model can still misinterpret a passage, combine unrelated details, treat malicious document text as an instruction or invent a citation.

For claims with material consequences, implement separate checks, constrain tool permissions and provide appropriate human review. Treat retrieved documents as lower-trust data than the application's instructions and user authorization rules.

## 8. The executable laboratory

This chapter's repository is deliberately small and can run in any Python 3.10+ environment with no packages, GPU, API key or network access.

The required lab **does not execute a neural RAG model, web retrieval or actual document parsing**. Instead, it uses **16 explicitly annotated synthetic traces** to teach stage-boundary diagnosis. Each trace records the list of document IDs that survived acquisition, extraction, chunking, indexing, candidate retrieval, ranking and context packing. It also records a reference relevance set, a trusted authorization scope and an answer-support annotation.

### 8.1 Inspect the fixture schema

A shortened case looks like this:

```json
{
  "case_id": "c07_ranking_noise",
  "question": "Where is the service recovery checklist?",
  "top_k": 2,
  "gold_ids": ["runbook"],
  "retrieved_ids": ["runbook", "postmortem", "policy"],
  "ranked_ids": ["postmortem", "policy", "runbook"],
  "context_ids": ["postmortem", "policy"],
  "expected_label": "ranking"
}
```

The actual fixture also contains source, extraction, chunking, indexing, authorization and answer fields; all are validated before diagnosis. The example means **the relevant ID was available in candidates, but fell below the top-two cutoff**.

### 8.2 Run the lab

```bash
cd career-forge-rag-m03-c01-lab

# Overview of all 16 synthetic cases
python run_lab.py demo

# Full analysis with evidence paths and reference-label checks
python run_lab.py evaluate --json

# Inspect one failure boundary in detail
python run_lab.py case --id c07_ranking_noise

# See an answer with a valid citation ID but unsupported claim label
python run_lab.py case --id c09_unsupported_claim --json

# Check the implementation's own correctness
python -m unittest discover -s tests -v
```

**Expected outcome for the provided fixtures:** all 16 cases are assigned their expected boundary labels, and the unit tests pass. This shows that the deterministic classifier implements the **specified rules** for the provided cases. It does not report an accuracy score for real-world incident diagnosis, nor a measured improvement in retrieval or answer quality.

The sample corpus is intentionally tiny. No personal data is necessary. Authorization scopes are trusted fixtures; a real product must derive permissions from authenticated identity and server-side policy, not from a query parameter.

### 8.3 A look inside the diagnostic rule

The lab checks whether a gold evidence ID survives each stage:

```python
for stage, field in (
    ("source_coverage", "source_ids"),
    ("extraction", "extracted_ids"),
    ("chunking", "chunked_ids"),
    ("indexing", "indexed_ids"),
    ("retrieval", "retrieved_ids"),
):
    hits = gold & set(trace[field])
    if not hits:
        return finish(stage, f"First observed evidence loss: {stage}")
```

Real source code adds contract validation, top-k ranking, context assembly, authorization blocking, answer-support review and citation validity checks. Do not copy this excerpt alone into production: it assumes existing human relevance labels and omits security checks for brevity.

### 8.4 Included scenarios

| Case group | IDs | Learning point |
|---|---|---|
| Good results | `c01`, `c12` | Supported answer, or appropriate abstention when evidence is absent |
| Before retrieval | `c02`–`c05` | Source coverage, parsing, chunking and index publication are separate contracts |
| Retrieval to context | `c06`–`c08` | A missed candidate, bad rank and omitted context are different problems |
| Answer and citation | `c09`–`c11`, `c13`, `c14` | Incorrect claims, invalid attribution, unsupported answers and over-abstention |
| Blocking / uncertain | `c15`, `c16` | Unauthorized context requires stopping; missing support judgment requires review |

### 8.5 What the tests actually cover

The test suite checks stage order, reference labels, JSON output, input-schema invariants, duplicate IDs, invalid top-k values, impossible context selections, abstention contracts, basic authorization scope handling and downstream error exposure after an upstream change.

One particularly useful test repairs the retrieval candidate list without changing the rank order. The outcome shifts from a **retrieval** failure to a **ranking** failure. This is a simple demonstration of an important engineering reality: **the earliest visible problem can hide additional defects later in the pipeline**.

It is not a substitute for integration tests against a real search service, an LLM provider or actual human judgments.

## 9. Designing a useful production trace

To investigate real failures, carry forward enough metadata to join the indexing path with the query path. A practical minimal schema may contain:

```json
{
  "trace_id": "request-redacted-017",
  "query_fingerprint": "hash-or-safe-evaluation-id",
  "principal_scope": "trusted-tenant-scope-id",
  "corpus_snapshot_id": "docs-2026-11-24-r4",
  "extractor_version": "parser-v2",
  "chunker_version": "splitter-v3",
  "embedding_contract": "encoder-id-dimension-normalization",
  "index_snapshot_id": "index-r9",
  "retrieval": {"candidate_ids": ["docA:chunk2", "docB:chunk1"]},
  "ranking": {"selected_ids": ["docB:chunk1", "docA:chunk2"]},
  "context": {"included_ids": ["docB:chunk1"], "budget_tokens": 1200},
  "generation": {"model_version": "model-contract", "citation_ids": ["docB:chunk1"]},
  "evaluation": {"support_label": "unreviewed"}
}
```

The values above are **illustrative**, not instrumented output from the lab. The diagnostic harness works on a simpler fixture format and does not read this operational schema directly.

**Versioning matters.** A model query encoded with one embedding configuration should not silently search an index built using an incompatible one. An updated PDF should not quietly reuse an old source hash. A retry should not mask which index snapshot answered the user's request.

**Data minimization matters.** Production traces can contain user questions, restricted text, tokens, customer names and internal instructions. Do not record raw prompts or retrieved content by default. Prefer safe IDs, hashes, redaction, access controls, retention policies and explicitly approved diagnostic sampling.

A tracing system helps reconstruct the execution path, but it cannot on its own decide whether a natural-language claim is true. For that you need reviewed evidence, evaluation tasks or an appropriately validated judge. OpenTelemetry provides general tracing conventions; managed evaluation tools offer specialized RAG assessments, with their own assumptions and costs.

## 10. A disciplined debugging playbook

Use this sequence when a user reports an incorrect RAG answer:

**Step 1 — Reproduce the question safely.** Record the query, expected outcome, user scope, request ID and relevant environment. Replace sensitive inputs with representative fixtures where possible.

**Step 2 — Establish evidence.** Identify the authoritative source and version. If none exists or two sources conflict, label the evaluation case as unresolved rather than inventing a gold document.

**Step 3 — Inspect source-to-index lineage.** Verify acquisition, extraction, chunk ID, source hash, index revision and document authorization. Stop immediately on unauthorized access.

**Step 4 — Inspect retrieval before ranking.** Save candidate IDs and ranks separately. Check whether reference evidence is absent from the candidate set or merely demoted in the selected top-k.

**Step 5 — Inspect the exact context sent to the model.** A document appearing in a retrieval trace is not proof it reached the prompt. Check budget truncation, reordering, sanitization and deduplication.

**Step 6 — Audit the claims, not just the citation syntax.** Mark each consequential claim as supported, contradicted or unsupported by the provided evidence; then independently evaluate the authority and freshness of the source.

**Step 7 — Change one variable and rerun a fixed evaluation set.** Compare baseline and candidate versions by query category. Keep error counts, costs and latency visible. Record regressions, not only successes.

When a fix works on one incident, avoid proclaiming systemwide improvement. Evaluation questions should cover the kinds of queries users actually ask, including exact identifiers, paraphrases, no-answer requests, stale documents and access-scope boundaries.


> **Pause & retrieve:** What extra experiment would be needed before calling ranking the root cause?

## 11. Engineering trade-offs and failure responses

> **Reading session 3/3 · ~15 min** — Engineering trade-offs and failure responses. Focus on the examples and confirm the stated limitation before continuing.

| Symptom | Tempting reaction | Safer next action |
|---|---|---|
| Source missing from all results | Increase top-k | Verify source acquisition and index revision |
| Exact product ID ignored | Replace the LLM | Check tokenization, lexical baseline and retrieval test cases |
| Correct document in candidates, not in top-k | Add more context | Inspect reranking, cutoff and measured relevance |
| Correct document in top-k, absent in prompt | Change embeddings | Inspect context packing and truncation |
| Correct context, unsupported answer | Rewrite the prompt blindly | Audit claims with a fixed context; compare response variants |
| High similarity score, wrong document | Increase threshold | Use relevance judgments; inspect query classes and score semantics |
| Well-formed citation to irrelevant passage | Assume groundedness | Verify passage-to-claim support separately |
| Unauthorized passage in context | Treat as ordinary quality bug | Block output, investigate policy enforcement and affected exposure |
| No reference judgment exists | Auto-label the output a hallucination | Flag for human review and improve evaluation annotation |

**Latency versus visibility:** recording every token, retrieved text and intermediate prompt may increase cost and privacy risk. Start with lightweight per-stage IDs, counts, versions and timings, then use carefully controlled diagnostic capture when necessary.

**Recall versus precision:** retrieving more candidates might increase the chance that evidence is present, but also increase noise and context cost. Before changing candidate count or reranker strategy, identify the evaluation goal and budget.

**Confidence versus evidence:** a numeric similarity score is a relationship between representations, not a calibrated probability of correctness. Likewise, agreement between two models does not establish source fidelity.

**Automation versus judgment:** automated checks are excellent for deterministic contracts, provenance, referential integrity and regressions. For semantic grounding, a qualified human label or separately validated evaluator is still needed. The right automation is the one whose limitations you can state precisely.

## 12. Practical exercises

### Exercise 1 — Triage five failures (required)

Run `python run_lab.py evaluate --json`. Select `c03`, `c06`, `c07`, `c08` and `c09`. For each case, provide the first observed boundary and the specific stage transition that proves the result. Do **not** use the final answer text as your only justification.

**Acceptance:** five stage classifications, five evidence paths and a sentence explaining why each is not yet causal proof.

### Exercise 2 — Reveal a downstream failure (required)

Copy fixture `c06_recall_miss` to a new local JSON file. Insert `runbook` into its retrieved candidate list without changing the ranked order or context. Run the custom input with `--input`. Explain why a ranking failure becomes visible after the retrieval failure is repaired. Preserve the original fixture for baseline comparisons.

**Acceptance:** the label changes from retrieval to ranking and the changed trace remains contract-valid. `matches_expected` will be false until the copied fixture's expected label is updated; that is an expected indication that the reference annotation was not modified along with the experiment.

### Exercise 3 — Test top-k and context packing (required)

Take `c07_ranking_noise`, change `top_k` from 2 to 3 and rerun. The relevant item enters the eligible ranked set, but the provided context still omits it. Explain why the observed boundary changes to context assembly. Do not claim that increasing top-k always improves answer quality.

**Acceptance:** a recorded changed label and an explanation of the difference between candidate retrieval, ranking and prompt selection.

### Exercise 4 — Citation audit (required)

Compare `c09_unsupported_claim`, `c10_wrong_citation`, `c11_missing_citation` and `c16_unreviewed_support`. Identify which checks are deterministic and which rely on an external human-provided support judgment.

**Acceptance:** valid citation IDs are never described as sufficient proof of claim correctness.

### Exercise 5 — Incident report (recommended)

Write a 350–500-word incident review: symptoms, source authority, earliest observed boundary, unresolved causal hypotheses, proposed controlled test, security implications, and acceptance criteria for the fix. Include one possible regression that your proposed fix could cause.

**Acceptance:** the report separates observation, hypothesis and conclusion and uses at least one paired comparison against an unchanged baseline.

### Extension — Multi-evidence questions

The lab's survival rule treats **any one labeled document** as sufficient. Design a richer annotation where a question requires both a policy document and its exception table. Explain how the evaluation should change if one but not both of those sources survives. You do not need an LLM to answer this design question.

## 13. Knowledge check

1. A document is listed in object storage, but its answer paragraph is absent from parsed text. What is the earliest observed boundary?
2. The correct chunk was retrieved in the top 20 but excluded after reranking to top 3. Is this a recall failure at initial candidate retrieval or a ranking failure?
3. The correct passage is in top-k but not in the prompt. Which component should be inspected first?
4. Why is a citation such as `[runbook]` insufficient to prove a claim?
5. Why can the first observed failure be different from the root cause?
6. What makes a relevance label or answer-support label trustworthy enough for this lab?
7. What should happen if an unauthorized tenant's document reaches assembled context?

### Self-check answers (review after attempting the questions)

1. Extraction, given the evidence-bearing passage was present in the source.
2. Ranking, provided the correct candidate really was present before reranking.
3. Context assembly, including truncation and packing configuration.
4. The referenced document may not contain the claimed fact, or the claim may misuse or contradict it.
5. Upstream configuration, version mismatch or interacting bugs can cause a later boundary to drop otherwise valid evidence.
6. They must be explicitly provided and reviewable; this lab's labels are fixture annotations, not predictions.
7. Stop the unsafe path and investigate the authorization boundary, regardless of the answer's apparent quality.


## 14. Production readiness checklist

- [ ] Every evaluation query has an authoritative, versioned evidence judgment or is marked as unanswered/ambiguous.
- [ ] Source IDs and revisions survive parsing, chunking, indexing, retrieval and context assembly.
- [ ] Retrieval candidate order is logged separately from reranked top-k and actual packed context.
- [ ] All changes to chunking, index versions, encoders and prompts can be associated with a reproducible run.
- [ ] User/tenant authorization is enforced with trusted identity before content reaches the model.
- [ ] No-answer cases test abstention independently from ranking.
- [ ] Citation referential integrity is checked; factual support is reviewed separately.
- [ ] Logs minimize raw user and document content and have an explicit access/retention policy.
- [ ] A proposed fix is evaluated on the same reference cases and recorded with possible regressions.
- [ ] Team members can explain the difference between an **observed boundary**, a **causal hypothesis** and a **proven root cause**.

### Exit gate for this chapter

You are ready to proceed when you can classify at least five annotated failures using intermediate evidence, explain an authorization-stop scenario, and propose a controlled counterfactual that would help distinguish two plausible causes. The goal is diagnostic reasoning, not memorizing a list of failure names.

---

## 15. Sources and editorial verification

### Supplied course transcript: the pedagogical starting point

- **`Production-RAG.txt`, ~1:33:18–1:34:46:** introduces the five named problems: bad chunking, embedding mismatch, retrieval noise, context overflow and hallucination. This chapter retains those categories while separating finer pipeline boundaries.
- **`Production-RAG.txt`, ~2:22:17–2:25:30:** motivates traces, metrics and evaluation as tools for understanding multi-stage system behavior. The discussion is adapted into an explicit observability contract, without claiming that logs alone verify correctness.
- **Source-coverage matrix:** `RAG-13 — Failure modes and root-cause diagnosis`, marked supported; numerical prevalence claims and universal fixes require independent evidence.

### Independently verified technical background (accessed 2026-11-24)

1. **Microsoft Learn — Retrieval augmented generation and indexes**: explains the dependence of RAG on document preparation, retrieval configuration and prompt design. <https://learn.microsoft.com/en-us/azure/foundry/concepts/retrieval-augmented-generation>
2. **Microsoft Learn — RAG evaluators**: separates retrieval assessment from groundedness and other answer-level evaluations. <https://learn.microsoft.com/en-us/azure/foundry/concepts/evaluation-evaluators/rag-evaluators>
3. **Microsoft Learn — RAG prompt engineering**: discusses retrieved context, context limits and contradictory information. <https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-prompt-engineering>
4. **OpenTelemetry — Python instrumentation**: explains trace instrumentation and the use of semantic conventions. <https://opentelemetry.io/docs/languages/python/instrumentation/>
5. **Ragas — Metric catalog**: distinguishes context recall from faithfulness and related evaluation constructs; its model-driven metrics are *not run* in this laboratory. <https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/>

**Claims intentionally *not* made:** that a fixed percentage of deployed RAG systems fail, that retrieval alone accounts for a universal percentage of errors, that a single chunking strategy is optimal for all corpora, or that a passing synthetic test establishes production correctness. These claims are not established by the supplied material and are not supported by the lab.

---

## 16. Transition to the next chapter

You now know how to inspect the path of evidence and classify the first observable failure. But the laboratory's reference judgments were handed to you. In a real evaluation program, **someone must decide which questions represent user needs and which documents genuinely answer them**.

That leads directly to **`rag.m03.c02 — Building Evaluation Questions and Relevance Judgments`**, where we will construct and review the dataset that makes diagnosis meaningful.

**Takeaway:** A wrong answer is a symptom. Evidence lineage shows where to look; controlled experiments establish why it happened.
