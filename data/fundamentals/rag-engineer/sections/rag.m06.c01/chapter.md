---
id: rag.m06.c01
guide: production-rag
module: rag.m06
title: Parent–Child Retrieval and Late Chunking
subtitle: Search precisely, recover enough context, and distinguish retrieval-time expansion from contextual token pooling
level: advanced
kind: architecture
priority: recommended
status: mapped
language: en
content_version: 1.0.0
last_technical_check: 2026-11-24
estimated_read_minutes: 45
estimated_lab_minutes: 75
prerequisites:
- rag.m04.c03
recommended_background:
- rag.m01.c04
- rag.m02.c04
- rag.m03.c03
- rag.m05.c04
learning_objectives:
- Explain parent–child indexing, retrieval, context expansion, and evidence lineage.
- Build a scoped child-to-parent retrieval path with stable identity and versions.
- Distinguish late chunking from parent expansion or contextual text prepending.
- Compare evidence coverage and context costs against simple chunk retrieval.
source_topics:
- RAG-21
source_coverage: supported
source_anchors:
- Production-RAG.txt [2:50:53–2:55:20]
- Production-RAG.txt [6:25:30–6:39:42]
verification_status: transcript-inspected-and-primary-references-reviewed
lab_path: ../labs/rag.m06.c01/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m06.c01.zip
source_original_sha256: be71eeeda4a393593bf297836d1305034121f1aa183df74ceb5dddeb362e5fab
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m06.c01.md
---

# Parent–Child Retrieval and Late Chunking

> **Engineering question:** You can retrieve an exact sentence from a technical runbook, but the sentence depends on procedures or definitions located in neighboring paragraphs. Should you index bigger chunks, retrieve the whole source, or change how chunk embeddings are computed?

A monitoring assistant is asked: **“How do I rotate the Atlas service token and verify it worked?”** The source has three paragraphs: one explains how to rotate the token, the next describes the verification check, and the last identifies what may be logged. An isolated search hit may contain *rotation* and *token*, yet fail to include the evidence needed for the verification half of the answer.

We have a real design tension. Small chunks improve the granularity of matching and often make source selection easier; larger passages can make instructions comprehensible but increase context size and introduce irrelevant text. **Parent–child retrieval** separates *what we search* from *what we return as evidence*. **Late chunking** addresses a different stage: it changes *how each chunk vector is built* by contextualizing token representations before pooling.

Neither is automatically superior to a simple chunk index. Both add complexity that must be justified with a versioned evaluation dataset and an explicit cost and security policy.

**Scope:** Module 06 is an **optional advanced module**. Students can complete the required Production RAG core using Modules 01–05. This chapter builds on `rag.m04.c03` (context enrichment), while remaining runnable with a stand-alone Python standard-library laboratory.

---

## 1. Learning objectives and evidence

After this chapter, you should be able to:

1. Explain parent–child indexing, retrieval, context expansion, and evidence lineage.
2. Build a scoped child-to-parent retrieval path with stable identity and versions.
3. Distinguish late chunking from parent expansion or contextual text prepending.
4. Compare evidence coverage and context costs against simple chunk retrieval.

**Deliverable:** Run the companion lab, commit its JSON report and passing tests, add a query-level comparison of child-only versus parent-expanded evidence, and submit one ADR with a source-version and authorization policy.

### 1.1 Source grounding and editorial additions

The supplied `Production-RAG.txt` illustrates parent-document retrieval at **[2:50:53–2:55:20]**: find small chunks first, then resolve them to a larger source segment. It later contrasts early and late chunking at **[6:25:30–6:39:42]**, while also presenting a simpler simulation in which text context is appended before embedding. These are useful teaching examples, but they must not be treated as the same algorithm.

The transcript mentions numerical gains for late chunking, overlapping chunks and combined approaches. Such gains are **not general-purpose constants**. The original late-chunking paper and reference implementation describe a specific mechanism and empirical setting; they do not establish that every technical corpus will improve by the same percentage. This chapter retains the central concepts, but its security contracts, evaluation protocol and toy experiments are original editorial extensions.

Primary sources include the [LangChain ParentDocumentRetriever reference](https://reference.langchain.com/python/langchain-classic/retrievers/parent_document_retriever/ParentDocumentRetriever), the original paper [*Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models*](https://arxiv.org/abs/2409.04701), the [authors’ implementation](https://github.com/jina-ai/late-chunking), and the authors’ [technical explanation](https://jina.ai/news/late-chunking-in-long-context-embedding-models/). Library APIs and model capabilities must be pinned and retested at integration time.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why the correct hit can still be insufficient → Implementing the parent–child baseline | ~15 min |
| 2 | Late chunking: a different point in the pipeline → Designing the comparison fairly | ~15 min |
| 3 | Production engineering and failure boundaries → Summary and next steps | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Why the correct hit can still be insufficient

> **Reading session 1/3 · ~15 min** — Why the correct hit can still be insufficient. Focus on the examples and confirm the stated limitation before continuing.

Consider the following source, treated as a single authorized parent passage:

```text
Document: atlas-token-guide, revision 2
Title: Atlas token rotation and verification

[Paragraph 0]
For Atlas service token rotation, rotate the token in the
credential manager and update the application secret reference.

[Paragraph 1]
After rotation, verify the new Atlas token by running the
/health/auth check and confirming a successful signed request.

[Paragraph 2]
Never log the token string; record only the rotation timestamp
and audit reference.
```

If the retrieval index contains one searchable record per paragraph, a query emphasizing *rotation* may surface paragraph 0. That paragraph contains good evidence for the first half of the question, but not for verifying success. A standard top-1 retriever cannot repair this after the fact by asking the language model to infer missing steps.

You can react in several ways:

- Increase the indexing chunk size, at the risk of blurring distinct intents and increasing index/query costs.
- Add overlap, which duplicates content and still may not capture distant dependencies.
- Include trusted document or section metadata in the searchable representation, as explained in `rag.m04.c03`.
- Search small children and expand selected results to a larger authorized parent at query time.
- Change the embedding procedure so that chunk vectors reflect surrounding text, when a compatible long-context encoder is available.

The last two choices solve related but **different** problems. Parent expansion changes the passage returned as evidence; genuine late chunking changes the representation used to rank chunks. They can be combined, but their effects should be evaluated separately before combining them.

### 2.1 Precision of matching versus completeness of evidence

A *precise hit* answers: “Which small span looks most relevant to this query?”

*Complete evidence* answers: “Does the assembled, authorized context contain everything needed to answer the actual question?”

These properties are not interchangeable. A child-only retriever can correctly identify the source document while returning only one of two required facts. Parent expansion may raise completeness without changing the identity or rank of the matched source. Conversely, expansion may include an unrelated secret or outdated instruction unless the parent boundary and ACL are correct.

For multi-part questions, use a task-specific completeness test: label the required evidence units, then verify whether they appear in the retrieved context. That is a **coverage check on known evidence**, not a semantic proof that any subsequently generated answer is faithful.

---

## 3. Parent–child retrieval: the mechanism

A parent–child retriever normally maintains two linked stores:

- A search store holding **small child chunks** (and often their embeddings, text and metadata).
- A parent document store holding **larger passages** or source documents, each with an identity and access policy.

The child-to-parent mapping is a contract. Every child must resolve to the correct parent **and source version**. At query time, search operates on children but the selected parents form the context sent to the answer-generation stage.

```text
INDEXING

Authorized document / source revision
                |
         parent segmentation
                |
      +---------+----------+
      |                    |
  Parent store          child splitter
  [id, version,             |
   source, ACL,         child records
   original text]       [child -> parent ID]
                           |
                     searchable index

QUERY TIME

Authenticated caller -> resolve tenant/roles
                |
       retrieve authorized children
                |
        rank and select top-k
                |
          resolve parent IDs
                |
  recheck parent ACL + source version
                |
   deduplicate + enforce context budget
                |
   return parent text + source citation
```

**Important:** A parent can be a whole document, a page, a section or another bounded passage. It does **not** have to be an entire file. If a PDF contains separate sections with different permissions, making the entire PDF a single parent is an unsafe design. The parent must be no broader than the access-control unit used to protect its content.

### 3.1 Why search on children?

The ranking surface contains more specific text. A child about verification is less likely to be diluted by neighboring paragraphs about audit logs or unrelated operational details. A parent-level embedding often summarizes many unrelated concepts into a single vector; depending on the task, the smaller unit may rank more effectively.

There is no theorem that smaller chunks always rank better. Child size changes term density, BM25 length normalization, semantic representation, latency and the number of index entries. Evaluate rather than assume.

### 3.2 Why return parents?

Because the answer generator often needs relationships that span children: a prerequisite preceding an instruction, a definition, the exception attached to a rule or the verification step after a command. Returning the parent avoids forcing the generator to guess the missing relationship.

The exchange is straightforward: **more complete evidence for potentially more context tokens**. Parent expansion can cause higher costs or push other sources out of the context window. A system should select parents under a budget, maintain citations, and consider more targeted sibling-window expansion when the entire parent is unnecessary.

### 3.3 Mapping, versions and duplicates

A stable source identity is not enough by itself. A child ID should be associated with a **specific parent revision**. When a document is updated, old child records and parent mappings must be invalidated or retired consistently. Otherwise the search may identify a sentence from version 2 and expand to a parent from version 3, silently mixing conflicting instructions.

Similarly, several top-k child hits may point to the same parent. Expand that parent only once, while retaining the matched child IDs for debugging and attribution.

The companion lab uses a deterministic hash of tenant, document ID, revision and paragraph position to derive stable identifiers. A database-backed implementation may use UUIDs and transactions instead; the essential requirement is correct provenance and consistent invalidation.

---

## 4. Implementing the parent–child baseline

The lab uses a small corpus of six fictional technical documents with 14 child paragraphs. The retrieval algorithm is an actual, deterministic **BM25 lexical ranker**, implemented in Python. It is not a neural vector store. The goal is to isolate the child–parent architecture from changes introduced by embedding models.

### 4.1 Build the index

Each `Document` has `doc_id`, `version`, `tenant`, `allowed_roles`, `title`, and `paragraphs`. The index stores the immutable parent alongside its children. In this teaching corpus, each short document is one parent and each paragraph is one child. The same pattern generalizes to large manuals with parents defined at section level.

```python
from parent_child.demo import documents
from parent_child.engine import build_index

index = build_index(documents())
assert len(index.parents) == 6
assert len(index.children) == 14
```

Child records are not accepted as a source of ACL authority. They refer to their parent, whose policy is checked using an `AccessContext` created by trusted application code.

### 4.2 Compare child evidence and parent evidence

```python
from parent_child.engine import (
    AccessContext, search_children, search_parents, assemble_context
)

actor = AccessContext("acme", frozenset({"sre"}))
question = "Atlas service token rotation"

child_hits = search_children(index, question, actor, k=1)
parent_hits = search_parents(index, question, actor,
                             child_k=1, parent_k=1)
context = assemble_context(index, parent_hits, actor,
                           char_budget=1600)

print(child_hits[0].text)
print(context[0]["citation"])
print(context[0]["text"])
```

The child result covers token rotation; the expanded context also includes verification. The citation identifies the original **`atlas-token-guide@v2`**. The system does not fabricate a neural similarity score or ask a model to generate a response. It builds a verifiable context that could later be supplied to a properly constrained answer-generation component.

### 4.3 Fail-closed context assembly

Context assembly checks that the caller can still access the parent and that the parent identity, version and matched child IDs remain consistent. A caller may supply a trusted source-version ledger to reject stale results:

```python
# The document has been updated to revision 3 since search happened.
context = assemble_context(
    index, parent_hits, actor,
    current_versions={"atlas-token-guide": 3},
    char_budget=1600,
)
assert context == []
```

This models a **version check**, not a distributed transaction. In production, ACLs can also change between the child search and the call to the generator. The parent store and final context assembly must consult the current authoritative policy, not a cached authorization decision. The lab uses an immutable policy snapshot plus a recheck against the actor supplied at assembly time. It does not implement a real external authorization service or live revocation feed.

The context builder refuses to silently slice a parent that exceeds the budget, because arbitrary truncation could change the meaning of the cited passage. A production system might select bounded sibling windows or smaller parents instead, with explicit provenance.

### 4.4 Two costs: indexed content and returned content

For the same corpus, parent–child retrieval introduces parent storage and a child-to-parent mapping. In a real system, child embeddings and the parent documents may be stored in different data services with independent consistency concerns. At query time, an additional lookup loads the parent and expands the answer context.

A basic budget is:

\[
C_{\text{context}} \approx \sum_{p \in \text{selected parents}} \operatorname{tokens}(p)
\]

This is not the total service cost. Embedding ingestion, vector storage, model calls, reranking, network traffic, cache misses and operational overhead also contribute. Parent expansion should be evaluated on *useful evidence per token*, not merely more text returned.

---


> **Pause & retrieve:** What is found in the child index, and what is actually returned to the model?

## 5. Late chunking: a different point in the pipeline

> **Reading session 2/3 · ~15 min** — Late chunking: a different point in the pipeline. Focus on the examples and confirm the stated limitation before continuing.

**Genuine late chunking** works at the embedding stage. It relies on an encoder that can process a long input and return **contextualized vectors for individual tokens** (or equivalent fine-grained representations). The method processes the document jointly and only afterward pools token vectors over each intended chunk span.

### 5.1 The two sequences

**Early chunking:**

```text
source text
   -> split into chunk A, B, C
   -> encode A independently -> vector A
   -> encode B independently -> vector B
   -> encode C independently -> vector C
   -> store vectors A/B/C
```

**Late chunking:**

```text
source text
   -> tokenize and encode jointly with long-context model
   -> contextualized vectors for all tokens
   -> align chunk boundaries to token spans
   -> mean-pool token vectors for each span A/B/C
   -> store contextualized chunk vectors A/B/C
```

The context may help a token such as *“it”* reflect what earlier text said *“it”* referred to. But this is **not** a guarantee that the encoder resolves every coreference or that the retrieval ranking improves on every query.

The original late-chunking paper explicitly places segmentation **after the transformer but before pooling**. This technical detail is the defining difference. Encoding an entire document into **one already pooled document vector** and then attempting to split that vector into chunk vectors is not the published method: a single pooled vector does not contain recoverable positions for each chunk.

### 5.2 Chunk-span pooling, precisely

Suppose a model returns contextualized token vectors \(h_1, \ldots, h_n\), and a chunk covers token positions \(a\) through \(b-1\). A simplified mean-pooling rule is:

\[
 e_{a:b} = \frac{1}{b-a} \sum_{i=a}^{b-1} h_i.
\]

This expression assumes valid token alignment and hides implementation details such as padding masks and model-specific pooling rules. Some models or interfaces do not expose suitable token embeddings. A generic embedding API that returns only one vector per request may be **insufficient to implement true late chunking**.

A correct end-to-end implementation must also handle:

- Token offsets and segment boundaries, including subword tokens and special tokens.
- The encoder's actual context-window length and truncation behavior.
- Context windows longer than a single model call, where cross-window context is not jointly available.
- Pooling masks and any embedding normalization expected by the vector index.
- Consistent model version, tokenizer version and embedding dimension for documents and queries.
- Memory and compute cost of long-context encoding, plus the consequences of updating a source document.

### 5.3 What the lab demonstrates—and what it does not

The required lab has a small `pool_token_vectors()` function that computes a real arithmetic mean over **provided numbers**. The fixture compares two deliberately constructed vector sets for a pronoun-like span:

```python
from parent_child.engine import pool_token_vectors, cosine

independent = [(0.0, 1.0), (0.0, 1.0)]
contextual = [(0.9, 0.1), (0.8, 0.2)]
query = (1.0, 0.0)

s0 = cosine(pool_token_vectors(independent, 0, 2), query)
s1 = cosine(pool_token_vectors(contextual, 0, 2), query)
# s0 == 0.0; s1 ~ 0.9848 (toy numbers)
```

**These vectors are invented to illustrate pooling and ranking geometry.** No transformer was run, no pronoun was resolved, and the similarity change is not a measured quality gain. The code demonstrates the **mathematical pooling operation only**, not actual late chunking. The paper's code and a compatible long-context embedding model are required for a genuine neural experiment.

An optional research task is to pin an available long-context encoder, verify that it exposes token-level states, align spans, and compare *early per-chunk encoding* with *late pooled token encoding* using the same document/query set. That experiment requires a separately documented environment and may require GPU memory or model downloads; it is **not a prerequisite** for this chapter or for completing the guide.

---

## 6. Parent retrieval, late chunking and contextual enrichment are different

| Mechanism | Index-time change | Query-time change | Main benefit sought | Main new risk |
|---|---|---|---|---|
| Ordinary child chunks | Embed/index chunks separately | Return matching chunks | Small, targeted evidence | Lost surrounding context |
| Parent–child retrieval | Store child-to-parent links and parents | Expand selected child hits to parent passages | More complete evidence | Higher context cost, ACL scope, stale mappings |
| Trusted metadata enrichment | Add verified context to indexed text | Retrieval uses enriched representation | Better entity/section disambiguation | Metadata errors and stale prefixes |
| LLM-created contextual prefix | Generate and index an explanatory prefix | Retrieve prefixed representations | Disambiguate otherwise isolated chunks | Unverified generated context, indexing cost |
| Late chunking | Pool chunk vectors from jointly contextualized token states | Usually retrieve chunks normally | Context-sensitive chunk embeddings | Model/tokenization complexity, long-context compute |

This is why a benchmark must isolate **what changed**. If a candidate simultaneously replaces the embedding model, increases chunk length, adds LLM prefixes, and returns parents, you cannot confidently attribute observed improvements to one technique.

An efficient experiment often begins with parent expansion alone because it can be implemented without changing the vector model. Then evaluate contextual enrichment or late chunking only if the evidence demonstrates a remaining representation failure.

### 6.1 A common architectural misunderstanding

It is tempting to describe late chunking as “embed the entire document, then split the embedding.” That phrase is incomplete enough to mislead. The method must preserve a **sequence of contextualized token embeddings** until after boundaries are identified. Simply slicing a one-dimensional document vector, splitting its dimensions into parts or attaching a string prefix to each chunk is **not late chunking**.

The companion lab includes no pretended model output. It provides a rigorous diagram and a small pooling exercise so students can learn the mechanism before moving to an actual encoder.

---

## 7. Designing the comparison fairly

A fair comparison keeps the document collection, query set, labels and access scope fixed. Change only the evidence-assembly policy:

- **Baseline A:** retrieve the highest-ranked child chunk and return that child.
- **Candidate B:** retrieve the same top child, resolve its parent, and return the authorized full parent.

For a more mature evaluation, add a baseline using the same **character or token budget** as the parent variant. Otherwise, the expanded variant has an unfair advantage simply because it returns more text.

The required lab uses five synthetic answerable queries. Each includes a predefined relevant parent and two labeled evidence phrases located in different child paragraphs. Those labels were deliberately constructed to teach the effect of expansion. They are **not independent human relevance judgments** and do not measure answer generation.

### 7.1 What to measure

Define and report independent outcomes:

1. **Parent Hit@1:** did the top-ranked child come from the relevant parent? This can remain unchanged after expansion.
2. **Evidence completeness@1:** did the returned context include all required labeled evidence spans?
3. **Context size:** how many characters or tokens did the chosen strategy provide?
4. **Unauthorized exposure:** did any disallowed source appear anywhere in results or assembled context?
5. **Stale-document exposure:** did a response use a superseded source version?
6. **Latency and cost:** measured under a realistic implementation, including parent-store fetches and any neural inference.

In the lab, evidence completeness is a deterministic substring check against human-authored fictional phrases. It does **not** understand entailment, sufficiency for arbitrary questions or generated-answer correctness.

### 7.2 Lab results and their interpretation

On the five hand-authored queries, using BM25 top-1 child ranking:

| Synthetic metric | Child-only | Parent-expanded |
|---|---:|---:|
| Relevant parent identified @1 | 5 / 5 | 5 / 5 |
| Both required evidence phrases in context | 0 / 5 | 5 / 5 |
| Total returned context characters | 468 | 1,435 |

The test corpus was constructed so that the required phrases occur in separate paragraphs. Therefore **the 0 → 5 gain is an expected property of this fixture**; it is not evidence that parent–child retrieval universally improves RAG by 100 percentage points. Equally important, the candidate uses approximately **3.1 times more context characters**. This comparison measures the **cost in text size**, not a model token bill or retrieval latency.

A real study should include cases where expansion hurts: irrelevant parents, large parents that crowd out a second useful source, conflicting versions, access-control boundaries or questions answerable from one short child. Include abstention cases and multi-hop questions that require evidence from different parents.

### 7.3 Avoid metric confusion

A correct parent ID does not mean the final answer is supported. An answer generator may omit a step, invent a dependency or cite the right document for the wrong claim. The evaluation system must treat retrieval completeness, groundedness and citation accuracy as **separate gates**. This distinction was developed in Modules 03 and 05.

Likewise, an improved retrieval score is not permission to send extra paragraphs to the model if those paragraphs are not authorized for the current user.

---


> **Pause & retrieve:** Why are parent expansion and contextualized token embeddings not equivalent?

## 8. Production engineering and failure boundaries

> **Reading session 3/3 · ~15 min** — Production engineering and failure boundaries. Focus on the examples and confirm the stated limitation before continuing.

### 8.1 Define a safe parent boundary

Do not assume all content in the same physical file shares one classification. If a manual contains public material and restricted credentials, it is not safe to expand any public child into the entire manual. Choose parents along access-control boundaries, or store separately authorized sections, then recheck the policy before context assembly.

A production policy should state which field controls access—tenant, organization, user, group, role, classification or a combination—and where those claims originate. Never derive effective tenant identity solely from a prompt, query parameter or retrieved document text.

### 8.2 Recheck permissions immediately before generation

Access can change after initial retrieval. A cached parent may be stale or revoked; a user may lose a role between the search and the LLM call. Make final assembly consult current policy and source revision. Ensure cache keys and invalidation rules incorporate those access and version boundaries.

The lab verifies toy ACLs at retrieval and assembly time. It also supports a trusted `current_versions` mapping for stale-source rejection. **It does not provide live revocation or a production authorization server.** Implementing those capabilities requires real integration tests against authoritative identity and document systems.

### 8.3 Plan index and parent-store consistency

Every child hit must point to a valid parent. Updates should produce a coherent snapshot rather than an old child mapped to a new parent. Define how ingestion handles partial failures, retrying a parent write, rebuilding child vectors and retiring obsolete chunks. Version the encoder and tokenizer together where they affect the index.

Monitor and alert on child-to-parent resolution failures. A production reader should not silently substitute a “closest matching” parent after an ID mismatch: that creates a provenance error.

### 8.4 Apply an expansion budget

Unlimited parent expansion can increase prompt costs, latency, context-window pressure and irrelevant information. A conservative approach is to set both *child_k* and *parent_k*, deduplicate parent IDs, and enforce a context limit. If a parent is too large, either reject it or use a documented, citeable sibling-window rule; do not silently truncate text and imply the full source was checked.

Record how often selected parents fail the context budget. A strategy that finds the right source but cannot fit it into the prompt is not an effective solution.

### 8.5 Decide whether late chunking is operationally justified

Long-context encoding has its own memory and latency profile. It may create new index invalidation costs because changing one paragraph can require recomputing contextualized token states for a much larger window. Model context limits, throughput, embedding quality, tokenizer alignment and supported pooling APIs must be verified for the exact model and software versions in use.

Do not make a long-term architectural commitment based on an unverified claim that one particular vendor or model is always “best.” Benchmark on the actual distribution of document lengths, genres, questions, updates and device constraints.

### 8.6 Log useful diagnostics without leaking documents

Useful metrics include source version, parent/child IDs, number of candidates, retrieved/expanded parent count, context bytes or tokens, policy-check outcomes, stale-resolution errors and per-stage latency. Avoid storing raw restricted passages in logs or tracing attributes unless strict operational need and access controls justify it. Log classifications and stable hashes instead where feasible.

---

## 9. Architecture decision framework

Start with the failure, not the technique:

| Observed failure | Smallest reasonable experiment | Adopt only if… |
|---|---|---|
| Correct child, missing neighboring step | Parent expansion or bounded sibling window | Evidence completeness improves within budget |
| Correct source, wrong entity or section | Verified metadata prefix | Hit position improves without false labels |
| Relevant concepts split across distant parents | Query decomposition or multi-hop retrieval | Multi-evidence quality improves, with safe scope |
| Context dependence harms independent chunk embeddings | Genuine late-chunking pilot | A compatible model beats the existing index on paired tests |
| Full parent includes restricted content | Split the parent by ACL boundary | No unauthorized material can enter context |
| Larger context causes cost or latency regression | Smaller parent or selective expansion | Quality and operational gates remain satisfied |

**Minimal ADR template:**

```text
Decision: Keep child-only / add parent expansion / investigate late chunking
Problem: Which failed queries and where did evidence disappear?
Baseline: Versioned corpus, model, chunk and query parameters
Candidate: Exactly what architectural element changed?
Safety: Tenant/ACL boundaries, stale-version handling, citation policy
Quality: Per-query retrieval and evidence-completeness deltas
Cost: Index entries, expanded context tokens, measured latency
Rollback: What switches us back to the previous index or context policy?
Open risks: Model compatibility, update cost, evaluation sample size
```

**Recommendation for this teaching sequence:** adopt the simplest mechanism that addresses a proven failure. Parent expansion is often easier to isolate and validate than changing the embedding algorithm, so it is a sensible first candidate when the problem is **insufficient returned context**, not necessarily when the problem is **incorrect initial ranking**.

---

## 10. Guided laboratory

The required lab is standard-library Python with no network requests. Its source is located under `career-forge-rag-m06-c01-lab/`.

### 10.1 Run it

```bash
cd career-forge-rag-m06-c01-lab
python -m parent_child.demo --out results/report.json
python -m unittest discover -s tests -v
```

**Expected artifacts:** `results/report.json`, passing test summary, and an ADR. The output includes per-query source matches, completeness flags, context sizes, source citations and a clearly labeled toy vector-pooling comparison.

### 10.2 Investigate the first query

Inspect the child-only text for `q1`. Verify that it covers token rotation but not verification. Then inspect the expanded parent and confirm both procedures are in the **same authorized, versioned source**. Explain why the top-ranked child source stays the same while the completeness result changes.

### 10.3 Stress the context budget

Reduce `char_budget` until the parent no longer fits. Does the system return partial text, silently truncate a citation or omit the result? Explain whether you prefer a hard omission, an explicit error or a bounded sibling-window fallback for a real service.

### 10.4 Test revocation and stale sources

Reassemble a previously selected parent with the wrong tenant/role and an out-of-date source version. Confirm that no context is produced. Explain why a *real* implementation needs live access to an authoritative policy and revision ledger.

### 10.5 Investigate representation, not just evidence assembly

The toy pooling function produces different cosine scores from manually supplied token vectors. Why is that **insufficient** to claim a late-chunking retrieval improvement? List the experiments needed: actual compatible token-level encoder, aligned spans, frozen labels, unchanged chunk boundaries, independent test queries and measured runtime.

### 10.6 Extend the experiment

Add one document where a large parent contains a distracting neighboring paragraph, and one long document whose parent exceeds the context budget. Add one query that needs sources from **two different parents**. Compare child-only, parent expansion and a bounded sibling-window policy under equal context budgets.

---

## 11. Knowledge checks

1. **Architecture:** A document has 2,000 tokens, a search chunk is 150 tokens, and its ACL changes between sections. How do you design parents and children without leaking a restricted section? Sketch index storage and query-time validation.
2. **Mechanics:** Why is “encode the full document into one vector and then split that vector” not genuine late chunking? State exactly where pooling belongs.
3. **Evaluation:** In a test, parent expansion raises completeness@1 but leaves hit@1 unchanged. Is this a contradiction? Explain what each metric measures and the effect of context size.
4. **Engineering:** When would you reject parent expansion even when completeness rises? Give two independently verifiable reasons, including at least one related to safety.

**Answer criteria:** A strong response names the trust boundary, describes an actual implementable data flow, distinguishes metric denominators and avoids presenting synthetic results as production findings.

---

## 12. Summary and next steps

- **Parent–child retrieval** searches small passages and expands selected, authorized matches into larger parent context, with explicit ID and version links.
- **Late chunking** uses long-context token representations and performs chunk-wise pooling *after* joint encoding. It is not contextual text prepending and cannot be reconstructed from one pooled document vector.
- The two mechanisms solve different problems: **returned evidence completeness** versus **representation quality**.
- Parent expansion adds context and lookup cost; late chunking adds model, alignment and compute constraints. Both require evaluation rather than blanket performance claims.
- Security applies to the expanded parent, not only the child hit. Citation integrity, access control and source freshness remain hard gates.
- The required lab implements real BM25 parent–child retrieval and toy vector pooling. It **does not execute neural late chunking, a vector database or an LLM**.

**Next chapter:** `rag.m06.c02` — *GraphRAG and Multi-Hop Retrieval* (optional extension). It explores cases where a single parent or independent chunks cannot represent relations that a question requires.

### Further reading

1. [LangChain ParentDocumentRetriever reference](https://reference.langchain.com/python/langchain-classic/retrievers/parent_document_retriever/ParentDocumentRetriever) — child–parent retrieval pattern and interface contracts.
2. [Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models](https://arxiv.org/abs/2409.04701) — original method and experimental framing.
3. [Jina AI late-chunking implementation](https://github.com/jina-ai/late-chunking) — reference code, model requirements and paper citation.
4. [Jina AI explanation of late chunking](https://jina.ai/news/late-chunking-in-long-context-embedding-models/) — diagrams and token-span pooling intuition.
5. [Sentence Transformers pooling modules](https://www.sbert.net/docs/package_reference/sentence_transformer/modules.html) — general pooling definitions; **not** a guarantee that a given model implements the late-chunking paper.

*Source policy: course-transcript observations and timestamps are identified above; architectural safeguards, evaluation methodology, code and teaching experiments are independently authored extensions. No numeric claim from the video is adopted as a universal benchmark.*
