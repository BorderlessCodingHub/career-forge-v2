---
id: rag.m03.c02
guide: production-rag
module: rag.m03
title: Building Evaluation Questions and Relevance Judgments
subtitle: Design an auditable retrieval test set before calculating any score
level: intermediate
kind: implementation
priority: core
estimated_read_minutes: 40
estimated_lab_minutes: 65
prerequisites:
- rag.m03.c01
recommended_background:
- rag.m02.c03
- rag.m02.c05
learning_objectives:
- Define a frozen retrieval evaluation collection, annotation policy, and expected artifacts.
- Distinguish graded relevance from unjudged items and incomplete evidence sets.
- Create and audit answerable, multi-evidence, and no-answer questions.
- Export versioned qrels while checking duplication, disagreement, and corpus drift.
source_topics:
- RAG-14
source_coverage: gap
verification_status: source-gap-declared-primary-docs-reviewed-stdlib-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m03.c02/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m03.c02.zip
source_original_sha256: b514071e7cbf1ca7ee3c18b34a1df10bc489503948b2cdc34a5aee15e1a35579
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m03.c02.md
---

# Building Evaluation Questions and Relevance Judgments

> **Engineering question:** What makes a query-level retrieval test trustworthy enough that improving its score would mean something useful?

You have built a RAG baseline and learned to trace where evidence may disappear. But the diagnostic in the previous chapter came with a hidden gift: somebody had already told you which source was relevant. In a real product, such labels are not magically available.

Imagine that your technical documentation assistant returns the wrong recovery procedure for an outage. One engineer changes `top_k` from three to five; another changes the embedding model. Both proudly report that their retrieval score increased. Then you inspect the evaluation set. It contains three questions—all written by the same engineer who implemented the system—and a single labeled document per question. The score may be numerically correct and still provide weak evidence about production quality.

**An evaluation dataset is not a list of convenient prompts. It is a versioned collection of information needs, evidence judgments, annotation decisions, and known blind spots.** The engineering work is to make those decisions reviewable.

This chapter builds that foundation with a fully offline Python lab. You will create a small, synthetic technical-documentation test collection, compare two simulated assessor labels, resolve an explicit disagreement, detect unsafe dataset changes and export retrieval *qrels*—the query-to-document relevance judgments used by standard information retrieval tooling. The next chapter will use those labels to calculate Recall@k, Precision@k and ranking-sensitive metrics.

**Source boundary.** The provided *Production RAG* transcript motivates the need to compare lexical and semantic retrieval and illustrates queries of different kinds (including error codes, acronyms and product identifiers, around 2:06:25–2:08:16). It does **not** provide a substantial method for collecting human relevance judgments, auditing label completeness, or preventing evaluation leakage. The curriculum marks topic `RAG-14` as a **source gap**. The evaluation methodology in this chapter is independently developed from the TREC/NIST and BEIR literature and identified editorial examples; it should not be represented as content explicitly taught in the supplied transcript.

---

## 1. Outcomes, prerequisites, and the finished artifact

By the end of this chapter, you should be able to:

1. Define a frozen retrieval evaluation collection, annotation policy, and expected artifacts.
2. Distinguish graded relevance from unjudged items and incomplete evidence sets.
3. Create and audit answerable, multi-evidence, and no-answer questions.
4. Export versioned qrels while checking duplication, disagreement, and corpus drift.

**Required prerequisite:** `rag.m03.c01 — RAG Failure Modes and Error Boundaries`. This chapter builds the labels that chapter previously assumed. You should also be comfortable with document IDs and source-version metadata from the RAG foundations modules.

**Hands-on deliverable:** `released-evalset.json`, `qrels.tsv`, a JSON audit report, passing unit tests, and a short written annotation policy. The lab uses Python's standard library and no paid APIs, vector database, model or GPU.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Begin with an information need, not a search query string → One question may need more than one document | ~15 min |
| 2 | Annotation protocol: independent review and adjudication → Worked example: the reproducible query-label lab | ~15 min |
| 3 | Engineering decisions and trade-offs → Summary and next chapter | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Begin with an information need, not a search query string

> **Reading session 1/3 · ~15 min** — Begin with an information need, not a search query string. Focus on the examples and confirm the stated limitation before continuing.

A *query string* is the literal text a user types. An *information need* is the underlying question the user hopes to resolve. They overlap, but they are not identical.

Compare these requests:

- “ECONNREFUSED” — possibly a diagnosis request, but the intended answer is not fully specified.
- “What does ECONNREFUSED mean for our service?” — asks for a definition and perhaps diagnostic guidance.
- “Which steps restore and verify the Atlas database connection?” — asks for a specific procedure and evidence of completion.

An evaluation case needs enough scope that a reviewer can answer: **What would count as success?** If the case simply says “What is the policy?”, the labeler must guess which policy, whose policy, and what aspect of it matters. Guesses by two labelers will not be comparable.

### 2.1 A usable query record

At minimum, record:

| Field | Purpose | Example |
|---|---|---|
| `id` | Stable query identity | `q04` |
| `text` | Actual wording presented to the retriever | “Which steps restore and verify the Atlas database connection?” |
| `type` | Coverage slice for analysis | `multi_evidence` |
| `split` | Development or held-out evaluation | `dev` |
| `scope` | Authorized portion of the corpus | `demo-org` |
| `answerability` | Reviewed information need status | `answerable` |
| `support_sets` | Minimal groups of source IDs sufficient together | `[["d06", "d07"]]` |
| `corpus_version` | Snapshot for which judgments are valid | `corpus-2026-11-01` |
| `review_status` | Annotation release gate | `ready` |

The lab includes these exact kinds of fields in `fixtures/dataset.json`.

Stable IDs matter because you want to compare **the same question** across two retriever versions. Query text matters because a seemingly small rewrite can change the required evidence. Scope matters because a “perfect” hit is not acceptable if the requesting principal could not read that document.

### 2.2 How to source good questions

A small pilot may use expert-authored questions over a **frozen synthetic corpus**. A mature evaluation collection should also draw, when appropriately permitted, from realistic search intents, support tickets, approved documentation tasks, and errors found during product testing. Remove or protect sensitive information before any dataset is shared.

Use a repeatable drafting workflow:

1. Pick a user task or information need.
2. Write the exact wording that someone in that role might use, without copying the target document's full answer phrase.
3. Specify the intended corpus version, authorized scope and expected answerability.
4. Identify what kind of evidence could satisfy the need.
5. Ask independent assessors to judge candidate documents, then adjudicate disagreements.
6. Record uncertainties and withhold cases that are not sufficiently specified.

**Do not always write queries by copying headings from the answer document.** That makes lexical matching unusually easy and can hide weaknesses on paraphrases. Conversely, random paraphrases from an LLM are not automatically representative of real user traffic. If you use generated questions to accelerate drafting, keep their provenance and have humans verify the intended information need and evidence.

## 3. The three pieces of a retrieval test collection

A minimal classical retrieval test collection has three primary artifacts:

```text
VERSIONED DOCUMENT CORPUS
    doc_id -> content, source, version, access scope

QUERY SET
    query_id -> text, task intent, split, expected answerability

RELEVANCE JUDGMENTS (QRELS)
    (query_id, doc_id) -> relevance grade, with review provenance
```

A retrieval experiment adds a fourth artifact, the *run*: `(query_id, doc_id, rank, score)`. That run is **not** an answer key. It is what a particular retriever produced and is compared with the fixed reference judgments.

NIST's TREC collections use relevance judgments against stated information needs; the exact judgment scale, collection task and judgment coverage vary. BEIR also organizes retrieval evaluations around corpora, queries and qrels across heterogeneous tasks. These patterns are useful even for small company-owned evaluation sets, although a 13-document teaching corpus is nothing like a community research benchmark.

### 3.1 Freeze the corpus

Suppose `d09` contains:

> “Record retention policy: keep routine service logs for 30 days before scheduled deletion.”

The question “How long are routine service logs retained?” can be judged against this exact text. If the policy changes to 90 days next month, the old reference judgment no longer answers a question about *current* policy in the same way. A retrieval score computed against a mix of old questions and new documents is difficult to interpret.

The lab uses:

- `corpus_version`: an explicit snapshot identifier;
- per-document `version` values;
- a SHA-256 digest of sorted document IDs, versions and texts;
- `corpus_version` recorded on each question and judgment.

That digest is a **reproducibility checksum, not a secure signature**. It detects accidental content changes in this exercise; it does not authenticate the publisher, prevent malicious modification or implement a production change-control system. For real projects, store the snapshot in controlled storage and record its acquisition, permissions, retention and approval history.

### 3.2 Choose your evaluation unit

You can judge relevance at multiple levels:

- **Document:** a complete runbook is relevant to the question.
- **Passage or chunk:** this particular text span answers the question.
- **Evidence set:** several passages together support the requested answer.

These units are not interchangeable. If you label the whole runbook relevant, a retriever can receive credit for returning an irrelevant chunk from that runbook unless you map labels to the actual retrieval unit. When switching chunking strategy, keep the parent source ID **and** a stable way to identify the answer-bearing evidence. Some experiments must be relabeled at chunk level.

Our lab uses **document-level** qrels with explicit support sets and evidence quotes. The previous chapter used simplified document IDs as evidence markers. Here we make the assumptions visible; a chunk-level follow-up would require passage IDs, offsets and parent-document mapping.

## 4. Relevance is not binary by default

Suppose a user asks for the steps to recover an Atlas database connection.

- An incident report mentioning a database outage is **topically related**.
- A recovery runbook containing a restart step is **directly answer-bearing** for that step.
- A payroll FAQ is **irrelevant**.
- A document nobody reviewed is **unjudged**.

The lab's editorial rubric is:

| State | Lab grade | Definition |
|---|---:|---|
| Irrelevant | `0` | Does not materially address the information need |
| Related, insufficient | `1` | On-topic but not sufficient to answer the task |
| Directly answer-bearing | `2` | Contains the requested evidence for its part of the task |
| Unjudged | *No pair exists* | The query–document pair has not been adjudicated |

**This is a teaching rubric, not a universal TREC standard.** Some TREC tasks use binary judgments; others use graded relevance. Your grading scale must be written down before measurements, and the threshold used by any metric must be declared in the next chapter.

Why distinguish grades `1` and `2`? A postmortem might receive grade `1` because it mentions the incident but offers no actionable recovery procedure. A RAG answer that cites it may look plausible but still fail to support the required steps. Treating every vaguely related document as sufficient evidence encourages false confidence.

### 4.1 Unjudged is not negative

This is one of the most consequential distinctions in retrieval evaluation.

If no row exists for `(q04, d10)`, it means **we do not know its relevance from this judgment set**. It does not mean a reviewer read it and found it irrelevant.

Some traditional retrieval evaluation tools make simplifying assumptions about unjudged results when computing particular metrics. Those conventions can be useful but can introduce bias when judgment pools are incomplete—especially when comparing a new retriever that finds documents not seen by the original labelers. NIST has published research specifically addressing incomplete and biased relevance judgments.

For this reason, the lab:

- stores only explicitly judged query–document pairs;
- emits `0` rows only for *explicit negative judgments*;
- never silently fills all missing pairs with `0`;
- reports **judgment coverage** without calling it accuracy or recall.

In our example, nine approved questions have 29 explicitly judged pairs among 117 theoretically possible in-scope pairs. That is a statement about **annotation completeness**, not retrieval success or failure.

### 4.2 A graded judgment is not a full answer-quality assessment

Even grade `2` is a statement that a source contains necessary information. It does not certify that an LLM will quote it correctly, interpret it safely, or produce an accurate answer. Claim-level grounding and citation review belong to `rag.m03.c04`; metrics on ranked retrieval lists belong to `rag.m03.c03`.

This separation prevents circular evaluation: a model cannot be declared correct merely because it cited a document labeled relevant.

## 5. One question may need more than one document

Consider the task:

> “Which steps restore **and verify** the Atlas database connection?”

One document says to restart the connection pool after database reachability returns (`d06`). Another says to run `/health/db` and confirm healthy status (`d07`). Both are required for a complete answer to this question.

A simplistic gold set `{d06, d07}` does not tell you whether one document is sufficient or both are needed. We therefore introduce **support sets**:

```json
{
  "query_id": "q04",
  "support_sets": [["d06", "d07"]]
}
```

One inner list represents one complete evidence combination. If two alternative complete combinations existed, they could be recorded as `[["d06", "d07"], ["d14"]]`. Here `d14` would be a hypothetical document containing the complete procedure; it is **not** present in the current lab corpus.

This representation is an editorial extension for RAG tasks, not the standard four-column qrels format. Standard qrels can express that `d06` and `d07` each have grade `2`, but **not** that the answer requires the joint set. Preserve the richer schema alongside qrels or a multi-hop evaluator may incorrectly mark a partial evidence set as sufficient.

### 5.1 Answerability needs explicit evidence

A *no-answer* example is different from one with no relevant labeled documents.

- **No relevant labeled documents:** may simply mean nobody has judged the right source yet.
- **Audited no-answer within a snapshot:** reviewers checked the scoped corpus and established that the requested evidence is not present there, under a documented test policy.
- **Unknown:** insufficient information to decide, perhaps because the query is ambiguous, the scope is unclear, or the source has changed.

The lab includes `q06`, a question about a fictional lunar launch plan. For the tiny, frozen 13-document synthetic corpus, both simulated reviewers explicitly assign grade `0` to **every** document. It is then legitimate to label the example “no answer **in this snapshot**.” That does **not** prove no such fact exists in the real world or another authorized collection.

This distinction matters for safe RAG abstention. Without an audited negative, “no hit found” might indicate a retriever failure rather than genuine absence of evidence.


> **Pause & retrieve:** How does unjudged differ from judged irrelevant?

## 6. Annotation protocol: independent review and adjudication

> **Reading session 2/3 · ~15 min** — Annotation protocol: independent review and adjudication. Focus on the examples and confirm the stated limitation before continuing.

A trustworthy label needs a defined procedure. A practical small-team workflow is:

```text
Query draft + frozen document snapshot
                  |
        Scope and intent review
                  |
       Candidate document pool
                  |
          +-------+-------+
          |               |
      Assessor A       Assessor B
          |               |
          +-------+-------+
                  |
       Disagreement check
                  |
         Adjudication note
                  |
      Relevance grade + quote
                  |
           Release audit
```

**Candidate pooling is imperfect.** Teams often judge documents returned by several retrieval systems rather than every item in a large collection. This saves labor but can bias a benchmark toward systems that contributed to the pool. Record which systems and versions supplied candidates. Include manual source discovery and random audit samples where appropriate; never imply a pooled judgment set is exhaustive without evidence.

### 6.1 A disagreement is information

In `q02`, assessor A gives the employee-portal instruction grade `2`, while assessor B gives it `1`. The adjudicator reviews the question and the source and records a final grade of `2` with an explicit rationale and evidence quote.

In `q12`, A gives a token-rotation document grade `2`, while B gives it `0`. No adjudication is supplied. This query is **held** from the released dataset. The lab does not resolve it by taking an average of 1 or arbitrarily choosing one reviewer.

Disagreement may reveal a weak rubric or ambiguous question, not merely a careless labeler. Record the disagreement count and investigate patterns by query type. For larger projects, consider inter-assessor agreement measures, but do not substitute a single agreement coefficient for reviewing the most consequential disputes.

### 6.2 Evidence quotes and reviewer traceability

For directly answer-bearing sources, the lab requires an **exact supporting excerpt** from the frozen text. For example:

```json
{
  "query_id": "q01",
  "doc_id": "d01",
  "assessor_id": "A",
  "grade": 2,
  "evidence_quote": "input voltage 24 V"
}
```

The validator verifies that at least one grade-2 assessor or adjudicator quote actually occurs in the source text. This catches some obvious data-entry mistakes. It **does not verify** that the quote logically supports every aspect of the question. An expert reviewer must still decide whether the words mean what the annotation claims.

For real collections, also retain reviewer identity or controlled pseudonym, timestamp, policy version, conflicts, and access restrictions. Do not place private source text or secrets into public fixture archives or generic tracing logs.

## 7. Build a representative test mix

There is no universally correct fixed ratio of query types. The goal is to reflect **the questions your users actually ask** and expose failure modes your product cannot afford to miss.

For technical documentation, a starting set might cover:

| Slice | Example information need | Typical challenge |
|---|---|---|
| Exact identifier | Product `SQ-7742X` voltage | Tokenization and lexical precision |
| Error code | Meaning of `ECONNREFUSED` | Technical string preservation |
| Paraphrase | “How do staff sign in?” | Different wording from source text |
| Multi-evidence | Restore **and verify** Atlas | Multiple required passages |
| Policy/freshness | Current log-retention period | Version and effective date |
| Procedure | Rotate an API token | Ordering, completeness and safety |
| Accessibility | Applicable interface guideline | Acronym and version matching |
| No-answer | Query with no evidence in scoped snapshot | Retrieval failures versus abstention |

A serious collection should also reflect actual languages, document formats, user roles, query lengths and frequency of “hard negatives.” Consider both common queries and rare, high-impact failures. **A representative sample is not the same as a numerically balanced sample**; high-risk slices may deliberately be oversampled for regression tests, provided you report that choice.

### 7.1 Beware of dataset leakage

Suppose the development split contains:

> “What input voltage does SQ-7742X require?”

And the held-out test split contains:

> “WHAT input voltage does SQ-7742X require?!”

The wording differs only by punctuation and case. If you tune prompts, retrieval thresholds, term expansion or query rewrites against the first and claim the second is unseen evidence, the test has leaked information. The lab normalizes case and punctuation and flags the duplicate; `q11` is held pending correction.

Near duplicates are harder. “How many retries are allowed?” and “What is the maximum API retry count?” may share the same information need but not identical characters. Automated similarity checks help **suggest** pairs for review, not certify that two cases are independent. For rigorous evaluation, audit families of repeated queries, paraphrases and source-derived prompts across splits.

Do not automatically treat every shared source document as leakage: both splits often query a common corpus. Leakage happens when evaluation targets, answers, judgments or near-duplicate tasks influence tuning in ways that undermine the intended holdout.

### 7.2 Freeze a test set but keep the audit trail

An immutable evaluation release should record a versioned corpus, query list, qrels, annotation policy and known limitations. Corrections require a new dataset version and an explanation of what changed. If you edit the held-out test set repeatedly to accommodate system behavior, the test loses independence.

For production iteration, use at least two complementary pools:

- **Development / diagnosis:** inspect freely while building and debugging the retriever.
- **Held-out regression:** run less frequently, with controlled review of failure examples and documented changes.

Beyond this chapter's scope, teams may introduce time-based test sets, blind annotation, and monitoring samples. The `LLM Evaluation & Observability` volume develops experiment design, confidence and governance more deeply.

## 8. Worked example: the reproducible query-label lab

The provided lab is intentionally small and inspectable. It contains 13 fabricated technical documents and 13 question candidates. Two *synthetic assessor personas* provide labels for selected query–document pairs; those annotations were **authored for education**, not collected from human evaluators.

The canonical directory is:

```text
career-forge-rag-m03-c02-lab/
  rag_evalset/
    __init__.py
    core.py
  fixtures/
    build_fixtures.py
    dataset.json
  tests/
    test_evalset.py
  run_lab.py
  README.md
  audit-report.json
  released-evalset.json
  qrels.tsv
  test-results.txt
```

### 8.1 Run it

```bash
python --version               # Python 3.10+
python fixtures/build_fixtures.py
python run_lab.py demo
python run_lab.py list
python run_lab.py audit --json
python run_lab.py export --output released-evalset.json
python -m unittest discover -s tests -v
```

No additional installation is required.

### 8.2 The decision that prevents misleading scores

The validator only releases queries that pass its explicit gates. At the time of this edition:

| Query | Intended challenge | Decision | Reason |
|---|---|---|---|
| `q01` | Exact product identifier | Release | Two matching labels and exact evidence quote |
| `q02` | Sign-in paraphrase | Release | Disagreement resolved with rationale |
| `q03` | Error-code meaning | Release | Evidence labeled consistently |
| `q04` | Restore **and** verify | Release | Two-document support set |
| `q05` | Retry policy | Release | Directly answer-bearing evidence |
| `q06` | No-answer example | Release | Explicit negative review of all 13 documents |
| `q07` | “What is the policy?” | Hold | Missing task specificity and answerability review |
| `q08` | Retention policy | Release | Frozen version and source evidence |
| `q09` | Accessibility standard | Release | Reviewed answer-bearing document |
| `q10` | Token rotation | Release | Reviewed procedural source |
| `q11` | Product question duplicate | Hold | Normalized duplicate across splits |
| `q12` | Credential procedure | Hold | Unresolved assessor disagreement |
| `q13` | Log-retention question | Hold | Label references an older corpus version |

The audit yields **9 releasable queries, 4 held queries**, and two assessor disagreements, one of which is adjudicated. Across the released questions, 29 query–document pairs are explicitly judged out of 117 scoped possible pairs. The 88 remaining pairs are **unjudged, not automatically irrelevant**.

These counts are facts about a **constructed teaching fixture**, not results from real workers or a production retrieval system.

### 8.3 Read the implementation

The lab's `audit_dataset` function verifies snapshot checksums, query identity, case-normalized duplicates, corpus-version compatibility, grader identity, grade values, two-assessor completeness, adjudication consistency, scope, evidence excerpts and no-answer certification. A simplified form of the judgment gate is:

```python
# Teaching excerpt; the full implementation also checks IDs, versions and scopes.
def accepted_label(a_grade: int, b_grade: int, adjudicated: int | None):
    if a_grade == b_grade:
        return a_grade
    if adjudicated is None:
        return None   # unresolved, not a guessed grade
    return adjudicated
```

Read `rag_evalset/core.py` for all enforced contracts. **The program checks internal dataset consistency; it does not independently determine whether a human judgment is semantically correct.** In fact, all assessor judgments were constructed by the lab author. That is why the output should be called an *audit of synthetic labels*, not a measurement of human annotation quality.

### 8.4 Export qrels with the right semantics

A standard four-column TREC-style qrels row looks like:

```text
q01 0 d01 2
q01 0 d02 0
q02 0 d03 2
q03 0 d05 2
q03 0 d13 1
q04 0 d06 2
q04 0 d07 2
```

The columns are `query_id`, historical iteration placeholder, `doc_id`, and `relevance_grade`. The `0` in the **second column** is an iteration placeholder, not an irrelevance judgment. The final column is the grade.

`qrels.tsv` includes only reviewed pairs from releasable queries. There is no row for an unjudged document. The export preserves both grade `0` negatives and grade `1` related-but-insufficient items, and retains grade `2` for answer-bearing evidence. Different scoring tools may interpret grade thresholds differently, so the next chapter will **explicitly define relevance threshold and unjudged policy before calculating metrics**.

Qrels alone cannot express the joint-evidence requirement of `q04`. The richer `released-evalset.json` preserves `support_sets` for that reason.

### 8.5 Try a controlled correction

Copy the source fixture and resolve the `q12` disagreement with a documented adjudication. The laboratory test `test_resolving_disagreement_adds_q12_to_release` demonstrates the transition from held to approved. That transition **only** shows that the record became internally consistent; the provided adjudication was still authored in a synthetic scenario.

Next, add a new document to the corpus without labeling it for `q06`. The no-answer case must be held, because the earlier exhaustive negative review is no longer exhaustive. The test `test_no_answer_loses_release_when_corpus_expands` catches exactly that regression.

Finally, intentionally corrupt a document and leave the digest unchanged. All queries are held under the lab's conservative global policy. This may seem strict for a tiny fixture; in a real system, you would version and release individual dataset snapshots rather than patch the contents of an already approved benchmark.


> **Pause & retrieve:** What makes a question unsuitable for a held-out benchmark?

## 9. Engineering decisions and trade-offs

> **Reading session 3/3 · ~15 min** — Engineering decisions and trade-offs. Focus on the examples and confirm the stated limitation before continuing.

| Decision | Simple option | More rigorous option | Why it matters |
|---|---|---|---|
| Question source | Expert-written examples | Production-intent sampling with privacy review | Realism vs cost and access |
| Evidence unit | Document IDs | Passage IDs + offsets + source versions | More precise attribution at higher labeling cost |
| Labels | Binary relevant/irrelevant | Explicit 0/1/2 + unjudged state | Distinguishes related content from sufficient evidence |
| Annotation | One reviewer | Independent reviewers + adjudication | More review time, clearer disagreement handling |
| Candidate selection | Top results from baseline retriever | Multi-system pooling + manual/random sampling | Reduces single-retriever selection bias |
| No-answer labeling | “Search returned nothing” | Reviewed scope with documented negative coverage | Prevents falsely calling retrieval misses unanswerable |
| Dataset splits | Ad hoc shuffle | Frozen grouped splits and duplicate review | Reduces test contamination |
| Versioning | Mutable spreadsheet | Frozen corpus/query/label manifests | Enables reproducible comparisons |

For a pilot with a few dozen high-value use cases, a controlled spreadsheet can still work if its fields and review history are structured. Once runs, graders and dataset versions multiply, machine-readable exports become important. Do not adopt tooling before defining the meaning of the labels it will contain.

## 10. Production notes: reliability, security and governance

### 10.1 Review authorization before relevance

A reviewer with access to the full document corpus might inadvertently label restricted documents as relevant to a user's question. That label must not become an instruction to retrieve restricted content at runtime. Keep **information need**, **source relevance**, and **authorization** separate. The lab's `scope` is a synthetic stand-in, not authentication. A production dataset must use trusted source-access decisions and ensure evaluators only handle content they are authorized to view.

A scoring script should not reward a retriever for exposing private documents, even when they contain the answer. Consider an explicit safety failure for unauthorized retrieval, measured separately from relevance.

### 10.2 Minimize sensitive information

Real support questions can include user names, account IDs, credentials, ticket contents or confidential procedures. Prefer pseudonymization and synthetic reproduction where possible; control access to raw labels and annotator notes; ensure exported fixtures do not accidentally include secrets. Query strings alone can reveal sensitive activity.

### 10.3 Track source authority and time

A policy document can be topically relevant but obsolete. Record effective dates, source ownership and document revisions where task correctness depends on freshness. An example with an out-of-date source should fail a relevant currency or authority check rather than be silently accepted as sufficient.

### 10.4 Expect annotation uncertainty

Large corpora cannot generally be judged exhaustively. A new retriever might surface valuable documents that no reviewer has seen. Before drawing strong conclusions from a regression, sample those newly retrieved, previously unjudged documents for assessment. Compare the judgment pool composition and report its limitations. NIST's research on pooling bias and incomplete judgments motivates this practice.

### 10.5 Separate retrieval tests from answer tests

A *retrieval evaluation* asks which sources a retriever surfaced in what order. An *answer evaluation* asks whether a produced response answers the question, is grounded, cites appropriate evidence and behaves safely. They may use related source labels but require distinct test outputs. This chapter creates **retrieval judgments**; it does not issue an answer-groundedness verdict.

## 11. Knowledge checks and exercises

**Exercise 1 — The missing judgment.** A query has one document labeled grade `2`; a newly configured dense retriever returns an unjudged document first. Should the system score the first result as grade `0`? Explain what additional review is needed. **Acceptable answer:** the pair is unknown; do not silently transform it into a negative, and inspect metric conventions before comparing runs.

**Exercise 2 — Multi-evidence support.** A question asks for recovery *and* verification. The reranker returns only `d06` (recovery), not `d07` (verification). The qrels file lists both as grade `2`. Explain why a ranking metric over independently relevant documents may not fully capture end-to-end evidence sufficiency. **Acceptable answer:** the full required support set is `['d06','d07']`; only one step is available, even though one grade-2 source was retrieved.

**Exercise 3 — Change the corpus.** Extend the source fixture with one document containing a direct answer to `q06`, recompute the corpus digest and run the audit. What happens? **Acceptable answer:** the negative case loses its exhaustive coverage and must be held until the new source is reviewed; the no-answer claim cannot simply be carried forward.

**Exercise 4 — Resolve a disagreement.** Write an adjudication for `q12` that records the final grade, the relevant source phrase and the reason for the decision. Run the audit again. **Acceptance criteria:** the new annotation is internally consistent, the rationale is recorded, and the release status changes only after all checks pass. A passing validator does not eliminate the need for a real expert decision.

**Exercise 5 — Design your own test slice.** Write six candidate questions for a technical documentation product: one exact identifier, one paraphrase, one time-sensitive policy, one multi-evidence question, one scoped-access question, and one unknown-answerability case. Assign each an authorized scope, frozen corpus reference and review status. **Acceptance criteria:** no ambiguous pronouns, no hidden assumptions about the available corpus, and an explicit plan to distinguish unjudged from negative pairs.

**Exercise 6 — Audit for leakage.** Create a new variant of `q01` in a different split with equivalent meaning but different wording. Explain why exact normalization may miss it. **Acceptance criteria:** propose a manual grouping/review rule for variants derived from the same information need, rather than claiming string equality solves semantic duplicates.

### Mini-assessment rubric (10 points)

| Area | Points | Evidence |
|---|---:|---|
| Information need and scope | 2 | Questions are precise and authorized |
| Label policy | 2 | Grades 0/1/2 and unjudged interpreted correctly |
| Evidence completeness | 2 | Answer-bearing and multi-source support clearly represented |
| Audit decisions | 2 | Duplicates, conflicts and version mismatch addressed |
| Reproducibility | 2 | Frozen artifacts, passing tests and limits recorded |

**Completion criterion:** at least 8/10 points and no unresolved blocking data-integrity or access-control issue in the submitted release. In this educational fixture, 74 passing automated tests confirm software behavior, not expert semantic accuracy.

## 12. Field checklist for an evaluation-dataset review

Before trusting a reported retrieval improvement, ask:

- [ ] Can I reproduce the exact corpus snapshot and source versions?
- [ ] Is every query's information need, user scope and expected answerability documented?
- [ ] Are the relevant **retrieval units** identified—whole documents or specific chunks?
- [ ] Do the grades describe answer support, topic relevance or a clearly defined combination?
- [ ] Are unjudged pairs kept distinct from reviewer-confirmed negatives?
- [ ] Are difficult questions, no-answer cases and multi-source requirements represented?
- [ ] Do the reviewer decisions have rationale and evidence where appropriate?
- [ ] Are duplicates and semantic variants reviewed across dev/test splits?
- [ ] Are changes to the corpus, query text and judgment policy versioned?
- [ ] Is source authority and authorization enforced outside the relevance label?
- [ ] Does the report state coverage, sampling bias and unresolved cases?
- [ ] Are we measuring retriever performance rather than confusing it with final answer accuracy?

If you cannot answer these questions, an impressive metric may be precise without being decision-useful.

## 13. Summary and next chapter

A useful retrieval benchmark starts with **representative information needs**, a **fixed and authorized source snapshot**, **reviewable relevance judgments**, and **honest uncertainty**. The program should reject ambiguous, duplicate, stale and disputed examples until they are reviewed. It must not fabricate negatives from missing labels or claim that an unanswerable query is proven by a failed search.

In the lab, nine cases pass the release gate, four remain held for specific reasons, and qrels export only explicit grades. The result is not a production benchmark; it is a reproducible example of **the kind of evidence a benchmark must have before we interpret its scores**.

**Next:** `rag.m03.c03 — Retrieval Metrics That Answer Different Questions`. There you will use the labeled set to compute Recall@k, Precision@k and a ranking-sensitive measure, while choosing and documenting how unjudged pairs and partially relevant documents are treated.

### Further reading and provenance

**User-provided reference (S3):** `Production-RAG.txt`, particularly the vector/BM25/hybrid comparison and varied test queries at approximately 1:57:53–2:08:16. This transcript offers motivation for query diversity, **not** a comprehensive relevance-labeling methodology. Source matrix `RAG-14` is marked *gap*.

**Primary evaluation and benchmark references (S1):**

1. NIST TREC, **How To TREC** — relevance judgments and evaluation collections: https://trec.nist.gov/howto.html
2. NIST TREC, **English Relevance Judgements** — examples of task-dependent judgment conventions: https://trec.nist.gov/data/reljudge_eng.html
3. NIST, **Reliable Information Retrieval Evaluation With Incomplete and Biased Judgements** (2007) — caution about incomplete pools: https://www.nist.gov/publications/reliable-information-retrieval-evaluation-incomplete-and-biased-judgements
4. NIST, **A Comparison of Pooled and Sampled Relevance Judgments** (2007) — sampling and pooling trade-offs: https://www.nist.gov/publications/comparison-pooled-and-sampled-relevance-judgments
5. BEIR project, **A Heterogeneous Benchmark for Information Retrieval** — multiple datasets and query/document relevance judgments: https://github.com/beir-cellar/beir
6. NIST `trec_eval` project — conventional qrels formats and metric definitions: https://github.com/usnistgov/trec_eval

**Original editorial material (S4):** the 13-document/13-question synthetic corpus, support-set schema, Python audit/release code and pedagogical scenarios are authored for Career Forge; they are not an established public dataset and should not be interpreted as human-annotated ground truth.
