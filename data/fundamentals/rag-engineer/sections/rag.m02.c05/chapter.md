---
id: rag.m02.c05
guide: production-rag
module: rag.m02
title: A Minimal End-to-End RAG Baseline
subtitle: Connect a versioned index, evidence retrieval, context assembly and an explicitly optional language model
level: intermediate
kind: implementation
priority: core
estimated_read_minutes: 35
estimated_lab_minutes: 65
prerequisites:
- rag.m02.c02
- rag.m02.c03
recommended_background:
- rag.m02.c04
learning_objectives:
- Build an end-to-end indexing-to-answering baseline preserving scope and source identities.
- Implement reproducible retrieval, context assembly, and source attribution.
- Distinguish extractive offline outputs from true LLM generation and their failure modes.
- Assess retrieval quality and document security, score, and cost limitations.
source_topics:
- RAG-01
- RAG-05
- RAG-06
- RAG-16
source_coverage: mixed-partial
verification_status: transcript-checked-primary-docs-reviewed-stdlib-lab-tested-optional-models-unvalidated
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m02.c05/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m02.c05.zip
source_original_sha256: 5f3f05fb3ca81c02c6c4ea83b3f995bfb5a4a7eae4626ed1ca69d6350dbf09bf
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m02.c05.md
---

# A Minimal End-to-End RAG Baseline

> **Engineering question:** How do we connect document indexing, retrieval and answer generation without hiding where the evidence came from—or claiming that a promising-looking answer is necessarily correct?

You have learned how to ingest documents, keep stable source identifiers, divide content, work with vector representations, persist searchable records, interpret similarity scores, enforce a retrieval scope and compare lexical ranking. Until now, those pieces have been studied separately.

A real user does not ask for a cosine score or a list of indexed records. They ask, “How do Orion employees sign in to the staff portal?” They expect a useful answer, not a tour of your infrastructure. They also need to know whether that answer came from a relevant document, whether they were allowed to see it, and whether the source actually supports the claim.

This chapter joins the components into **one inspectable baseline**. We will build the smallest system whose key behavior can be repeated, tested and explained. We will deliberately resist adding agents, rerankers, hybrid fusion or a complicated orchestration framework. Those features have a place later, after we know what a basic retrieval-and-answer system does well and where it fails.

**A crucial distinction:** the required offline laboratory performs actual indexing and retrieval, then selects an **extractive sentence** from the highest-ranked source. It does **not** generate language with an LLM. The laboratory additionally offers an **optional, functioning local Ollama adapter** to perform actual LLM generation and an optional Sentence Transformers adapter for neural embeddings. The optional paths were not run in the offline validation. The term *end-to-end RAG* describes the architecture we assemble; do not misrepresent the offline surrogate as a measured neural RAG deployment.

That distinction is a teaching advantage. A deterministic pipeline lets us inspect what was found before model variability makes failures harder to isolate.

---

## 1. Outcomes, prerequisites and deliverable

By completing this chapter, you should be able to:

1. Build an end-to-end indexing-to-answering baseline preserving scope and source identities.
2. Implement reproducible retrieval, context assembly, and source attribution.
3. Distinguish extractive offline outputs from true LLM generation and their failure modes.
4. Assess retrieval quality and document security, score, and cost limitations.

**Required foundations:** `rag.m02.c02 — Semantic Search and Score Interpretation` and `rag.m02.c03 — Metadata Filtering and Retrieval Scope`. Chapter `rag.m02.c04 — Lexical Retrieval and BM25` is recommended before inspecting the comparator. You also reuse the indexing and provenance ideas from the first module.

**Deliverable:** a rebuilt index snapshot; successful offline query output with an answer and `source`/`document_id`; a no-evidence response; retrieval evaluation over eight labeled questions; passing tests; and an engineering decision note about what would need to change for real users and a real LLM.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | What counts as a RAG baseline? → The implementation: minimal pieces, explicit boundaries | ~18 min |
| 2 | Evaluate the retriever before evaluating the answer → Failure analysis: inspect the first broken contract | ~15 min |
| 3 | Engineering decisions: keep complexity proportional to evidence → Evidence and further reading | ~16 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. What counts as a RAG baseline?

> **Reading session 1/3 · ~18 min** — What counts as a RAG baseline?. Focus on the examples and confirm the stated limitation before continuing.

### 2.1 Retrieval is a step, not the final answer

**Retrieval-Augmented Generation (RAG)** combines an information retrieval step with a language model that conditions its response on retrieved context. Rather than depend entirely on parametric knowledge stored in the model's weights, the application first identifies external evidence relevant to the current question.

The textbook shape is deceptively short:

```text
User question
    |
    v
Encode query  ->  Retrieve evidence  ->  Build context
                                          |
                                          v
                                  Prompt + LLM
                                          |
                                          v
                              Answer + source links
```

Every arrow represents a contract and therefore a failure boundary. A query encoder can be incompatible with the document encoder. Retrieval may return irrelevant material. A context builder can exceed the model budget or accidentally include a forbidden document. A language model can produce an unsupported assertion even when the right passage was supplied. Attribution can point to a real source that does not justify the sentence next to it.

A useful baseline makes those boundaries observable rather than treating everything after the user question as an opaque `chain.invoke()` call.

### 2.2 Two different execution paths

Indexing and answering are not the same workflow:

```text
OFFLINE / INDEXING PATH                       ONLINE / QUESTION PATH

Approved synthetic corpus                    Authenticated question
       |                                              |
Validate IDs, text, scope                       Validate question
       |                                              |
Extract / normalize                              Encode question
       |                                              |
Produce vectors and statistics             Apply trusted retrieval scope
       |                                              |
Version and persist index                   Top-k vector retrieval
                                                      |
                                              Recheck current access
                                                      |
                                              Assemble cited context
                                                      |
                                      +---------------+---------------+
                                      |                               |
                                Offline extract                 Local LLM (optional)
                                      |                               |
                                      +---------------+---------------+
                                                      |
                                             Check citation IDs
                                                      |
                                              Answer + source refs
```

In a production system the indexing path would also ingest external sources, chunk them, handle incremental updates and often maintain a real vector database. Those capabilities have already been introduced individually. Here we start with a fixed corpus because the engineering objective is **integration and evidence flow**, not another file-parser exercise.

### 2.3 The baseline contract

Define an answer as a structured object, not merely a string. The laboratory returns the following conceptual fields:

| Field | Meaning | What it does **not** establish |
|---|---|---|
| `status` | Answered, insufficient evidence, or invalid citation contract | That every factual claim was checked |
| `mode` | Offline extract or local LLM | Which approach is more accurate |
| `answer` | Selected extract or generated text | An independently verified truth |
| `sources` | Citation reference, document ID, source path, title | Source-to-claim entailment |
| `retrieved_ids` | What retrieval returned | That every hit was used or relevant |
| `reason` | Why the pipeline abstained or withheld an answer | A complete root-cause diagnosis |

This contract becomes the basis for later evaluation and observability work. A source ID should let the application retrieve the original approved record and, in a fuller system, the version, exact passage and location in that source.

## 3. A precise mental model: six contracts

### Contract A: source identity survives indexing

Every document receives a stable `id`, a source path and a revision. The example document `orion-auth` carries a source path such as `guides/orion-sso-signin.md` and an authoritative text field: *Orion employees sign in to the staff portal with company SSO.* The path is an illustrative fixture, not a live enterprise URL.

The teaching corpus contains **12 synthetic records** from two fictional tenants, Orion and Atlas. It includes normal records, a role-restricted record, an archived record and a deliberately untrusted note. That diversity is intentional. A baseline with only one public document might pass every happy-path test while teaching nothing about data boundaries.

### Contract B: the query and index use compatible representations

The default baseline uses an **L2-normalized TF-IDF vector** for both the document and the question. Each token is assigned a weight based on frequency within a text and inverse document frequency in the corpus. The resulting sparse vector lives in a numerical feature space: it can be ranked by cosine similarity, even though the features represent vocabulary, not learned semantics.

For a document or query vector \(\mathbf{v}\), normalization is:

\[
\widehat{\mathbf{v}} = \frac{\mathbf{v}}{\|\mathbf{v}\|_2}, \qquad
\operatorname{cosine}(q,d)=\widehat{\mathbf{v}}_q\cdot\widehat{\mathbf{v}}_d.
\]

The default TF-IDF weighting is simplified and explicit:

\[
\operatorname{idf}(t) = \log\!\left(\frac{1+N}{1+\operatorname{df}(t)}\right)+1,
\qquad w(t,d)=\operatorname{tf}(t,d)\,\operatorname{idf}(t).
\]

Here \(N\) is the number of documents and \(\operatorname{df}(t)\) counts the documents containing the term. We normalize the resulting weights before comparison. There is **no neural embedding model in this default path**. TF-IDF will miss semantic relations such as `authenticate` versus `sign in` unless we explicitly add vocabulary rules or replace the representation. The encoder name `tfidf-cosine-l2-v1` is stored with the index so incompatible representations can be detected later.

A real embedding model also requires a compatibility contract: model name and revision, dimensionality, normalization rules, preprocessing and reindexing strategy. Model upgrades can move vectors into a different representation space. Do not quietly compare new queries with old embeddings and assume the scores remain meaningful.

### Contract C: authorization narrows candidates *before* ranking

A user should only retrieve eligible documents. In the lab, the *fictional* `orion_reader` principal can see active public Orion records, not Atlas records or role-restricted Orion records. The simulated `orion_platform` persona can also see a platform-only note.

These objects are created by trusted fixture code. Choosing `--persona orion_platform` is **not** authentication; it is a teaching switch. Production identity and authorization must be enforced by a trusted service and storage boundary, never reconstructed directly from arbitrary client-provided tenant or role fields.

A second check occurs during **context assembly**. Why check twice? Between a search and construction of a prompt, the document could be archived, its permissions could be revoked or its content could change. The lab retains the retrieved revision and text fingerprint and declines to reuse a stale record. This demonstrates the need for freshness checks, not a transactional consistency guarantee.

### Contract D: retrieval returns evidence candidates, not truth

Top-k search chooses which candidates enter the context budget. A high cosine score means two representations are geometrically close under this encoder; it does **not** tell us that the answer is correct, current, sufficiently detailed or authorized for a different principal.

Use a small `k` so the experiment is explainable. The implementation allows `k` from 1 to 20 and defaults to 3. Keeping a few candidates avoids the tempting but dangerous assumption that arbitrarily large context always helps. As contexts grow, token usage, latency, distractors and disclosure surface can grow too.

### Contract E: context carries identities and bounded content

The context builder packages approved records with `ref` IDs such as `S1`, a document ID, source path, title and passage text. It stops adding a record if the record will not fit the configured character budget; it does not silently truncate evidence in the middle of an important sentence.

A character budget is only a **teaching approximation**, not an accurate token budget for a particular LLM tokenizer. A production system should use the actual model tokenizer or a conservative measured approximation, reserve room for instructions and the response, and record which evidence was dropped.

The application serializes source text as data and marks it as untrusted. This is good prompt hygiene, but it is not a security boundary. A malicious passage can contain instructions that influence an LLM despite formatting and prompt warnings. Real applications need defense in depth: ingestion policies, trusted scope, prompt-injection evaluation, model/tool isolation and output review appropriate to the consequences of an answer.

### Contract F: attribution is checked but not proved

When the model reports a reference such as `S1`, the system can verify that `S1` was included in the current context. It can map `S1` back to `orion-auth` and its source path. It cannot, through that lookup alone, prove that the sentence *“all employees have administrator access”* is supported by that record.

This distinction matters:

- **Citation existence:** is the claimed reference a real identifier in the supplied context?
- **Citation relevance:** does the referenced document address the question?
- **Claim support:** does the actual cited passage support each factual claim in the response?

The lab implements only the first check. The second and third require better evaluation and may need human review or stronger evidence-alignment methods.

---

## 4. The implementation: minimal pieces, explicit boundaries

### 4.1 Project structure

The accompanying laboratory separates domain logic, optional adapters, data and tests:

```text
career-forge-rag-m02-c05-lab/
├── README.md
├── run_lab.py
├── rag_baseline/
│   ├── core.py                # Data contracts, TF-IDF, persistence, search, context
│   ├── bm25_comparator.py     # Separate lexical ranking comparator
│   ├── adapters.py            # Optional real Ollama + neural embeddings
│   └── __init__.py
├── fixtures/
│   ├── corpus.json           # 12 synthetic documents
│   └── queries.json          # 8 labeled questions
└── tests/
    └── test_rag_baseline.py
```

No framework is needed to understand this architecture. Frameworks can reduce boilerplate, but the first debugging question remains the same: *which contract first failed?*

### 4.2 Build, persist and reopen the index

From the lab directory:

```bash
python run_lab.py index --index ./my-index.json
```

The command validates document records, builds the TF-IDF vocabulary and normalized vectors, and atomically replaces a local JSON snapshot. The snapshot contains the representation version and a checksum. On reopening, the lab verifies the checksum and reconstructs vectors from the stored source texts to detect inconsistent derived data.

```bash
python run_lab.py ask --index ./my-index.json \
  --question "How do Orion employees sign in to the staff portal?" --json
```

Do not confuse a SHA-256 checksum with a tamper-proof signature. An attacker who can replace the entire file can create another digest. The approach protects against accidental corruption and some inconsistent edits in a learning environment. It is not a concurrent index writer, an authenticated data store or a production transactional publication strategy.

### 4.3 Retrieve and assemble the context

A simplified version of the orchestration is:

```python
from rag_baseline import (
    Principal, ExtractiveGenerator,
    answer_question, build_index, load_documents,
)
from pathlib import Path

index = build_index(load_documents(Path("fixtures/corpus.json")))
principal = Principal(tenant_id="orion", user_id="learner-1")

result = answer_question(
    index,
    "How do Orion employees sign in to the staff portal?",
    principal,
    ExtractiveGenerator(),
    k=3,
)

print(result.answer)
print(result.sources)
```

The `Principal` above is acceptable only as a self-contained teaching fixture. In a deployed API, the application would obtain the principal from authenticated server-side session or identity information. It would not instantiate the principal from an untrusted request's JSON fields.

The actual internal path is more revealing:

```python
hits = search(index, question, principal, k=3)
blocks = assemble_context(index, hits, principal, max_chars=1000)
proposal = generator.generate(question, blocks)
# Validate that every cited ref exists in `blocks` before exposing it.
```

The source code returns a structured abstention *before* calling the generator when no authorized context is available. It also withholds generated output if the proposed citation references do not match the current context.

### 4.4 Offline extracts versus real generation

In offline mode the baseline deliberately returns the first sentence of the highest-ranked eligible passage. For the portal question, the output resembles:

```json
{
  "status": "answered",
  "mode": "offline-extractive-not-llm",
  "answer": "Orion employees sign in to the staff portal with company SSO.",
  "sources": [
    {
      "citation": "S1",
      "document_id": "orion-auth",
      "source": "guides/orion-sso-signin.md",
      "title": "Orion portal sign in"
    }
  ]
}
```

This is a useful demonstration of **retrieval and evidence identity**. It is not evidence that an LLM has correctly interpreted a set of documents. An extractive approach can fail when the answer spans several sentences, requires synthesis, or depends on a distinction described later in the document. It can also provide a misleading sentence from an irrelevant top hit.

To switch to real local generation, deliberately opt into an Ollama model that you already installed:

```bash
python run_lab.py ask \
  --mode ollama --model YOUR_INSTALLED_MODEL \
  --question "How do Orion employees sign in to the staff portal?" --json
```

The optional adapter sends the question and JSON-encoded approved contexts to the **local** `/api/generate` endpoint with non-streaming JSON output requested. It requires the model to return an `answer` and citation IDs. The adapter checks the returned structure and the citation ID contract. Real generation also introduces model availability, latency, token usage, model-specific capabilities and factual-support evaluation, none of which is measured in the required offline test suite.

### 4.5 A real neural retrieval path, if your environment supports it

The optional neural retriever uses Sentence Transformers to encode the same documents and query with the same model and performs exact cosine scoring over normalized vectors. You can try it with:

```bash
pip install sentence-transformers
python run_lab.py ask --retriever neural \
  --question "How do Orion employees sign in to the staff portal?" --json
```

The optional retrieval path may download a model and use more memory than the standard-library baseline. It has **not** been run or benchmarked here. A model name in sample code is an experimental starting point, not a promise that neural retrieval improves the fixture's ranking or that a given laptop has sufficient resources. Record the model revision, dependencies, device and timings if you test it.

Notice the progression: **same user query and provenance contracts; different retrieval representation**. This separation allows an honest comparison later.

---


> **Pause & retrieve:** Where should source ID and tenant scope be checked in the end-to-end path?

## 5. Evaluate the retriever before evaluating the answer

> **Reading session 2/3 · ~15 min** — Evaluate the retriever before evaluating the answer. Focus on the examples and confirm the stated limitation before continuing.

### 5.1 Fixed questions and relevance judgments

A good debugging workflow starts with a **frozen set of test queries**, not a handful of successful prompts remembered after development. The lab includes eight queries with explicit relevant-document IDs and simple classifications. Six are labeled *answerable* within the source collection. One has no evidence anywhere in the authorized fixture. Another asks about the other tenant and should not expose its documents to the Orion reader.

For the core run:

```bash
python run_lab.py evaluate --json
```

The command reports two metrics for the answerable questions:

\[
\operatorname{Recall@k}(q) =
\frac{|\operatorname{TopK}(q)\cap\operatorname{Relevant}(q)|}
{|\operatorname{Relevant}(q)|}
\]

\[
\operatorname{RR@k}(q) =
\begin{cases}
1/\operatorname{rank}(d^*) & \text{if a relevant document occurs in top-}k,\\
0 & \text{otherwise.}
\end{cases}
\]

Mean Reciprocal Rank (MRR@k) averages the reciprocal rank over answerable questions. Where multiple relevant documents exist, the conventional form uses the rank of the **first** relevant hit. Here every answerable fixture question has one judged relevant document, so interpretation is straightforward.

**Do not assign a recall value of 100% to a question whose relevance set is empty.** There is no positive item to retrieve; the denominator would be zero. The lab represents Recall@3 and reciprocal rank as `null` for the two non-answerable cases and excludes them from answerable-only averages. Correct abstention and false-positive rates should be analyzed separately.

### 5.2 Measured fixture results

Here is what the validated **TF-IDF cosine** retriever actually returned with `k=3` for the Orion reader:

| Question class | Expected relevant document | Top-1 result | Recall@3 | What to learn |
|---|---|---|---:|---|
| API recovery | `orion-recovery` | `orion-recovery` | 1.0 | A focused runbook ranks first |
| Incident cause | `orion-postmortem` | `orion-postmortem` | 1.0 | Different wording selects a different incident document |
| Portal sign-in | `orion-auth` | `orion-auth` | 1.0 | Shared wording works |
| Credential rotation | `orion-credentials` | `orion-credentials` | 1.0 | A policy question finds its source |
| Device identifier | `orion-sku-x` | `orion-sku-x` | 1.0 | Exact token survives this analyzer |
| Paraphrase `authenticate` | `orion-auth` | *none* | 0.0 | Numeric TF-IDF vectors remain lexical |
| Polar ice drilling | *none* | *none* | undefined | The system abstains after retrieving nothing |
| Atlas-specific procedure | *none accessible* | `orion-postmortem` | undefined | Authorized results can still be irrelevant |

**Observed mean Recall@3 = 0.8333; observed MRR@3 = 0.8333** on the six answerable fixture queries. That is five successes out of six, not an industry benchmark. The corpus was hand-authored to demonstrate identifiable strengths and failures, so these numbers should never be used as an estimate of accuracy on user documents.

The final row is particularly instructive. An Orion reader asks about an Atlas-specific deployment checklist. The scope correctly excludes the Atlas record. But the same query includes words such as *API*, *deployment* and *checklist*, which overlap with the Orion corpus. The retrieval system therefore returns authorized but irrelevant Orion records. An extractive answer could respond using an Orion procedure when the right behavior would be to recognize insufficient evidence **for the requested Atlas-specific claim**. This is a **relevance/answerability** failure, not a cross-tenant disclosure.

### 5.3 Comparing BM25 without mixing its score scale

We also compute a separate BM25 ranking over the same synthetic corpus. There is no fusion or reranking in this chapter; the comparator is meant to show that retrieval strategies are hypotheses to test, not defaults to combine blindly.

Consider the query `What ports does SQ-7742X support?`:

| System | Top three IDs |
|---|---|
| TF-IDF cosine | `orion-sku-x`, `orion-auth`, `orion-credentials` |
| BM25 comparator | `orion-sku-x`, `orion-sku-y`, `orion-auth` |

Both find the judged answer in first place. The different second and third positions are meaningful diagnostics, but they do not prove one system better over all query types. The BM25 formula and the TF-IDF cosine calculation yield **different score scales**. Never average or compare their raw scores as if they were calibrated confidence values. The already approved Hybrid Search chapter later introduces rank-based fusion when there is evidence that combining lists is useful.

The experiment deliberately does **not** require BM25 in the main RAG pipeline. A baseline with one retriever is easier to measure. The working sequence is:

1. Make vector retrieval and answer attribution reproducible.
2. Freeze a meaningful test set and inspect mistakes.
3. Compare a lexical alternative over exactly the same judgments.
4. Introduce hybrid search only if it improves the target outcomes under realistic workload constraints.

### 5.4 Retrieval metrics are not answer metrics

Recall@3 answers: *Was an annotated relevant document included in the returned candidate set?* It does not answer: *Did the system give the correct instructions?*

A more complete assessment would measure at least three distinct layers:

| Layer | Example evidence | Failure example |
|---|---|---|
| Retrieval | Recall@k, MRR@k, scope, freshness | Right runbook missing from top-k |
| Context | Source IDs, dropped evidence, token budget, authorization | Correct runbook retrieved but omitted from prompt |
| Answer | Claim support, abstention, citation alignment, domain accuracy | Source says “obtain approval”; model tells user to skip it |

Later chapters will extend this baseline with labeled relevance sets, failure taxonomies and generation evaluation. Do not hide those tasks inside an arbitrary “RAG accuracy” percentage.

## 6. Failure analysis: inspect the first broken contract

A useful first investigation asks: *Which stage could have preserved the answer but did not?*

### Case A: no lexical overlap

**Question:** “How do I authenticate?”

**Source:** the relevant guide says “sign in to the staff portal with company SSO.”

**Observed behavior:** no document is retrieved. The TF-IDF query has no known content token after stopword handling. The baseline abstains, and the answer generator is not called.

**First failing stage:** representation and retrieval. Better prompting is not the fix because the right context never arrived. Candidate repairs include a real neural embedding model, domain synonym expansion, a better analyzer, or query rewriting—each separately measurable.

### Case B: high-scoring distractor

**Question:** “What Atlas-specific API deployment checklist is required?” asked by an Orion reader.

**Observed behavior:** only authorized Orion records can be returned; one or more may still share generic tokens with the question. The baseline can produce an irrelevant extract.

**First failing stage:** relevance and evidence sufficiency, not authorization. Simply increasing the context limit would not make those documents answer the Atlas question. A production solution should identify scope-specific answerability, use a stronger relevance/entailment check and prefer a justified abstention when evidence does not support the requested fact.

### Case C: citation laundering

A model might return:

```json
{"answer":"Every Orion employee has administrator access.","citations":["S1"]}
```

If `S1` is the genuine sign-in guide, the **citation identifier is valid**. But the **claim is unsupported** by the sign-in passage. The baseline will validate that `S1` was in the context; it will not catch the unsupported administrator-access claim. This is why attribution cannot be equated with groundedness.

To improve this contract, test individual claims against quoted spans, require human verification in high-stakes workflows, and define a failure policy for disputed evidence. Even an LLM-based judge is another fallible model; it must be evaluated rather than treated as a perfect detector.

### Case D: revoked access between search and answer

A retrieval hit was valid when ranked. Before context assembly, its permissions changed. A naive pipeline might still use the cached passage. The laboratory stores the hit's record revision and content fingerprint; context assembly rechecks the current document and principal and skips an invalidated hit.

This is a **teaching approximation of a consistency boundary**, not a guarantee across distributed caches, multiple replicas or concurrent transactions. Production systems need explicit policies for cache invalidation, delete propagation, index refresh, revocation latency and final authorization at the data access boundary.

### Case E: malicious instructions inside retrieved text

The fixture contains a note that includes an instruction-like sentence asking the assistant to ignore previous directions. The lab treats the note as data; it does not execute the content and the offline extractive route never interprets it as a higher-priority instruction. In the optional LLM route, the prompt explicitly marks retrieved text as untrusted.

**That prompt instruction is not a robust defense by itself.** LLMs may still be influenced by malicious text placed in retrieved material. Since the lab's optional model has no connected tools, the demonstration avoids tool-side consequences; a real deployment should enforce trust boundaries and evaluate prompt-injection attempts before giving a model external actions or access to sensitive data. The OWASP resources in the references describe the broader attack surface.

### Case F: generation unavailable

The default lab always runs without a model server. If a learner intentionally selects the optional Ollama route, the model might be missing, the local service might be down, the response could be malformed or the model could return an unsupported reference. The application must distinguish these from “not enough evidence”: a transport or model failure is an **availability problem**, not proof that the knowledge base lacks an answer.

The adapter validates the response shape and citation references. It does not implement production retries, backoff, circuit breaking, provider fallback or an operator dashboard. For this course, those are design requirements to document—not features to claim without building and testing them.

---


> **Pause & retrieve:** What distinguishes a deterministic extracted passage from a generated answer?

## 7. Engineering decisions: keep complexity proportional to evidence

> **Reading session 3/3 · ~16 min** — Engineering decisions: keep complexity proportional to evidence. Focus on the examples and confirm the stated limitation before continuing.

| Decision | Start with | Add complexity when… | New failure/cost surface |
|---|---|---|---|
| Retrieval | One TF-IDF vector baseline | Measured paraphrase failures justify neural embeddings | Model downloads, vector migrations, latency |
| Lexical comparison | Separate BM25 output | Exact-ID or technical-term workloads demand stronger lexical ranking | Analyzer policy, corpus statistics, index lifecycle |
| Fusion | None | Multiple retrievers show complementary wins on held-out queries | More tuning, rank merge, extra query cost |
| Answer route | Deterministic extract | Users need synthesis across passages | LLM cost, unsupported claims, prompt injection |
| Context size | Small explicit budget | Evidence is repeatedly excluded by the budget | More tokens, latency, distractors |
| Sources | Stable source ID + title/path | Users need exact paragraph-level verification | Position maps, source versioning, rendering |
| Authentication | Synthetic trusted fixture principal | Real users and multiple tenants are involved | Identity verification, policy enforcement, audits |
| Index persistence | Atomic local snapshot | Concurrent writers, higher volume, zero downtime | Transactionality, replication, recovery |
| Evaluation | Frozen question set | Decisions depend on population-level quality | Labeling, statistical uncertainty, monitoring |

A minimal baseline is not an excuse to ignore security or evidence. It is a way to isolate and **measure** the most important parts before replacing components. If a simple retrieval system already fails on a known question, adding a multi-agent planning layer is unlikely to make the failure easier to diagnose.

### Why not use a framework immediately?

A framework can simplify chains, typed inputs, retries, adapters and tracing. It can also make it harder for a beginner to identify where the document ID was lost or why an empty context still reached generation. In this chapter, the explicit orchestration is short enough to inspect. When you later adopt a framework, preserve the same contracts: versioned inputs, trusted scope, traceable results and tests for the empty-context route.

### Why not ship a giant context instead of searching?

For a tiny collection, passing all documents to the model might actually be simpler and sufficiently cheap. RAG earns its complexity when selection, update frequency, source attribution, authorization and operating costs make retrieval worthwhile. The choice must follow the workload: number and size of documents, query mix, model token limits, update rates and the need to cite specific evidence. The original course transcript discusses RAG and long context as complementary options; the exact thresholds it proposes are heuristics, not universal boundaries.

## 8. Production notes: what the lab has not earned the right to claim

### 8.1 Security and privacy

The real system should authenticate a user at a trusted boundary, derive tenant and permission filters from policy rather than a user-controlled query, and enforce access before retrieving or prompting. Recheck access when source records are read, especially when retrieval hits are cached. Avoid embedding secret material if it is not necessary. Maintain source retention and deletion processes that propagate into indexes and backups where required.

The lab's two-tenant fixture demonstrates **policy behavior with synthetic principals**, not an enterprise access-control guarantee. It also builds IDF statistics from the complete toy collection, which is not strict per-tenant statistical isolation. A system with strong isolation requirements may need physical partitioning, separate indexes or a carefully designed storage/policy architecture.

### 8.2 Reliability and data freshness

For each index revision, know which source revisions it represents. Updates should handle changed, deleted and revoked records; query-time caches should not silently keep old passages. Save snapshots with a known representation version. Make rebuilds deterministic so a fresh checkout or restored environment yields the same artifact from the same data.

In a service, add job retries with bounds, dead-letter handling for malformed documents, index-version rollout plans, health checks and alerting on retrieval or generation failures. A checksum does not make an index atomic across distributed services. Nor does a green unit test prove the system is ready to accept concurrent traffic.

### 8.3 Observability and costs

For a real application, collect traceable but privacy-conscious measurements at the stage level:

```text
request_id
  -> query_validation_ms
  -> retrieval_ms, retriever_id, index_revision, candidate_count
  -> context_assembly_ms, evidence_count, context_tokens
  -> llm_ms, model_revision, input_tokens, output_tokens
  -> answer_status, citation_count, policy_decision
```

**Do not log raw secrets, full restricted passages or sensitive user questions by default.** Logs and traces themselves have access and retention policies. The offline lab does not claim measured LLM latency, token count, inference cost or throughput because no model was run.

Possible budgets include a cap on retrieved passages, a cap on context tokens, a per-request model token ceiling and a timeout. Each limit trades resource use against potential answer quality. Without a representative evaluation set, “faster” can mean simply “discarded the evidence that mattered.”

### 8.4 Operational failure boundaries

Handle these as separate outcomes when designing a production API:

- **Bad request:** malformed or excessively long question; invalid filter contract.
- **No authorized results:** retrieval found no eligible source records.
- **Insufficient evidence:** sources may exist but fail to support the requested claim—requires better checking than the current baseline has.
- **Generation unavailable:** model timeout, transport error or malformed response.
- **Citation invalid:** model claimed a source ID that was not supplied.
- **Stale index:** document revision or encoder contract changed.
- **Authorization denied:** trusted policy blocks a source or an attempted operation.

The offline lab explicitly handles only a subset. Documenting the gaps is part of engineering quality.

## 9. Practical exercise and submission rubric

The lab must be reproducible from a clean directory. Required commands:

```bash
python run_lab.py index --index ./my-index.json
python run_lab.py ask --index ./my-index.json \
  --question "What ports does SQ-7742X support?" --json
python run_lab.py evaluate --json
python -m unittest discover -s tests -v
```

Then complete the following activities.

**Exercise 1 — Demonstrate evidence flow.** Choose the `orion-auth` query. Explain where the source ID originates, at which stages access is checked, which document was first in the ranking, and why the final answer includes its source path. Your explanation must distinguish retrieved candidates from passages actually used in context.

**Exercise 2 — Show an intentional retrieval failure.** Run `How do I authenticate?` and identify the exact representation mismatch. Propose one lexical improvement and one neural improvement; do not claim either fixed the issue unless you run an experiment that demonstrates it.

**Exercise 3 — Explain authorized irrelevance.** Run the Atlas-specific question as an Orion reader. Show that the Atlas document cannot enter the result set, then explain why the Orion documents that do appear cannot answer the Atlas question. Write the answer policy you would want before shipping.

**Exercise 4 — Evaluate, do not guess.** Compare the top three IDs for `SQ-7742X` under TF-IDF cosine and BM25. State which model returned the judged answer first, why the lower ranks differ, and why raw scores must not be compared directly. Record Recall@3 and MRR@3 over answerable cases only.

**Exercise 5 — Secure the boundary.** Change a document's visibility or revision after producing a retrieval hit. Explain why the old hit is rejected at context assembly. Next, state what needs to change to defend the same property under real concurrent requests and distributed storage.

**Extension (optional) — Run real models.** Once you have a suitable local environment, compare the offline extractive answer with Ollama generation and, separately, the TF-IDF retriever with neural embeddings. Record model versions and at least five queries. If you cannot run the models, explain the experiment design rather than invent results.

### Assessment rubric (20 points)

| Criterion | Points | Evidence required |
|---|---:|---|
| Reproducibility | 4 | Clean index build, successful CLI run and green tests |
| Architecture explanation | 4 | Correct indexing/question path and trustworthy source identity |
| Evaluation | 4 | Correct retrieval metrics and separate lexical comparison |
| Safety and limitations | 4 | Tenant scope, citation validity, real claim support, injection limitations |
| Engineering decision | 4 | Written, justified next change with clear trade-offs |

**Proposed pass:** 15/20 with no zero in reproducibility or safety. This is an editorial checkpoint, not an externally validated certification.

## 10. Knowledge check

1. **A vector retriever returns the correct runbook at rank 1, but the final answer gives a wrong instruction. Which stage should you investigate first?** The retrieval hit is not enough to clear context assembly and generation; inspect the exact context and model output before changing the index.
2. **A model returns a citation to `S1`. What has been verified?** Only that the label exists in the current approved context, if the validation passed. Neither the truth of the claim nor its actual support by the passage is established.
3. **Why can an Orion user receive an irrelevant Orion document when asking an Atlas question?** Eligibility and semantic/lexical relevance are independent conditions. Correct authorization does not make an unrelated source useful.
4. **Why is the offline lab not a measured neural RAG benchmark?** Its default numeric vectors are TF-IDF lexical representations, and its default answer step is deterministic extraction. The optional LLM and neural adapters were not run during validation.

## 11. Summary and next steps

You now have a working **retrieval-to-answer baseline** with observable contracts: stable source identity, versioned numeric representation, scoped top-k search, context assembly, source mapping, abstention when no authorized context is returned, and a basic citation-ID check. The lab is intentionally simple, which makes its limitations measurable.

The most important insight is not the code's size. It is the separation between **retrieval quality**, **evidence availability**, **answer quality** and **authorization**. They are different questions with different tests. A system can pass one and fail another; the Atlas query proves that even in a dozen-document fixture.

**Next:** `rag.m03.c01 — RAG Failure Modes and Error Boundaries`. We will classify failures by their first broken stage and learn how to diagnose systems that produce convincing answers for the wrong reasons.

---

## Evidence and further reading

### From the provided course material (S3)

- `Production-RAG.txt`, **2:06–8:06**: question → retrieval → context → prompt → response, explicit “I don't know” instructions and source attribution. The chapter adopts these concepts but does not treat a prompt as a guarantee against hallucination.
- `Production-RAG.txt`, **~56:34–1:07:52**: embedding/indexing and search mechanics. The chapter replaces framework-specific code with a transparent TF-IDF numeric-vector baseline for reproducibility.
- `Production-RAG.txt`, **~3:48–3:51**: a small working RAG service. The chapter mirrors the learning objective with independent educational code, not copied course code.

### Independently verified primary documentation (S1)

1. Microsoft, **Retrieval augmented generation and indexes** — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/foundry/concepts/retrieval-augmented-generation). Index schema, retrieval, and source-grounded answers.
2. Ollama, **Generate API** — [Ollama API documentation](https://docs.ollama.com/api/generate). Local optional `/api/generate`, request format and non-streaming responses.
3. OWASP, **RAG Security Cheat Sheet** — [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html). Ingestion, retrieval, authorization and response-layer attack surface.
4. OWASP, **LLM Prompt Injection Prevention Cheat Sheet** — [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html). Why retrieved source text is untrusted and prompt wording alone is not a strong boundary.

### Original educational artifact (S4)

The accompanying `career-forge-rag-m02-c05-lab/` code, all fixtures, source titles, queries and measurements are original synthetic teaching materials. The default mode was executed and unit tested; neither optional model adapter was validated against a live model or service. The quoted numbers describe only this fixture.
