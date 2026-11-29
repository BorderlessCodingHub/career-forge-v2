---
id: rag.m01.c04
guide: production-rag
module: rag.m01
title: Chunking Strategies and Context Boundaries
subtitle: Split documents without losing the evidence required to answer a question
level: foundational
kind: implementation
priority: core
estimated_read_minutes: 30
estimated_lab_minutes: 40
prerequisites:
- rag.m01.c03
learning_objectives:
- Explain how chunk boundaries, size, and overlap can preserve or destroy usable evidence.
- Implement and compare fixed-size, recursive, and similarity-informed splitting strategies.
- Preserve source offsets and versions while measuring coverage and duplication.
- Choose a baseline and design a retrieval-quality experiment without claiming segmentation metrics prove retrieval quality.
source_topics:
- RAG-03
source_coverage: supported
verification_status: primary-sources-checked-and-stdlib-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m01.c04/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m01.c04.zip
source_original_sha256: 0a424e3a0e7ea531a80e10db4b0c40f65e13314996eb331f7969e551eccb06ce
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m01.c04.md
---

# Chunking Strategies and Context Boundaries

> **Engineering question:** What information is lost when a document is divided into retrieval-sized chunks—and how can we detect that loss before it reaches users?

A developer asks the Orion documentation assistant:

**“When must an unacknowledged production incident be escalated?”**

The incident runbook contains the answer:

> An unacknowledged production incident must be escalated to the incident lead after 15 minutes.

Imagine a splitter breaks that sentence just before *“15 minutes.”* The retriever might return the first fragment and omit the second. The language model would then see an incomplete instruction and might answer without the threshold, guess one, or correctly admit that the retrieved evidence is insufficient. **No generation prompt can recover a fact that was never provided as context.**

This is the central problem of *chunking*: choosing which parts of a document should travel together through retrieval. A chunk is not simply an arbitrary string of a convenient length. It is a **retrieval unit**, a **context unit**, and a potential **evidence unit**. Its boundaries influence which source information can be found, ranked, attributed, and passed to a model.

The preceding chapter (`rag.m01.c03`) produced trustworthy extracted records with identities, hashes and locators. This chapter takes those records and creates retrieval-sized segments. We will implement three approaches, measure their mechanical properties, and learn how to decide which to test for a real corpus.

**Scope boundary:** We do not create neural embeddings, build a vector database, run an LLM, or claim a retrieval-quality improvement in this lab. Those capabilities arrive in later modules. The *semantic-proxy* demonstration uses lexical TF-IDF similarity as a transparent stand-in for the notion of topic boundaries; it is **not neural semantic chunking**.

---

## 1. Learning objectives

By the end of the chapter, you should be able to:

1. Explain how chunk boundaries, size, and overlap can preserve or destroy usable evidence.
2. Implement and compare fixed-size, recursive, and similarity-informed splitting strategies.
3. Preserve source offsets and versions while measuring coverage and duplication.
4. Choose a baseline and design a retrieval-quality experiment without claiming segmentation metrics prove retrieval quality.

### Prerequisites

Read `rag.m01.c03` first. You should already be comfortable with Python functions and dictionaries, extracting document text, and the difference between a logical source ID and a content hash. Familiarity with embeddings is **not** required; that concept is taught in `rag.m01.c05`.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why chunking exists → Strategy B — Boundary-aware recursive splitting | ~15 min |
| 2 | Strategy C — Semantic chunking and a carefully labeled proxy → The lab: three strategies on the same corpus | ~16 min |
| 3 | Engineering decisions: how to select a baseline → Next chapter | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Why chunking exists

> **Reading session 1/3 · ~15 min** — Why chunking exists. Focus on the examples and confirm the stated limitation before continuing.

A source document may contain dozens of pages. A user question usually needs only one or two specific passages. Passing the entire document to a model for every question may waste context-window budget, increase processing costs and latency, and include irrelevant or conflicting instructions. A retrieval system normally represents **smaller units** so it can find the parts that are useful for a query.

The usual indexing path is:

```text
Original source
    |
    v
Extracted record with source ID + locator + content hash
    |
    v
Chunking policy: size + boundary rules + overlap
    |
    v
Chunks with source IDs + exact character spans
    |
    v
[Later] embeddings / lexical indexing / searchable store
```

A corresponding answering path, introduced in `rag.m01.c02`, retrieves candidate chunks and assembles them into context for a model. A downstream retriever will only see the chunks that indexing created. It cannot reliably reconstruct missing relationships unless adjacent content is also available and selected.

### 2.1 The chunk is a product decision, not merely a preprocessing artifact

Suppose a support system contains configuration guides, release notes, incident runbooks, code examples and API contracts. A single chunking strategy may behave differently for each:

| Content | Typical risk from a poor split | What should remain connected? |
|---|---|---|
| Incident runbook | Action separated from escalation threshold | Trigger, action, threshold and scope |
| API reference | Endpoint separated from request format | Method, path, headers, parameters |
| Source code | Function body disconnected from its name | Signature, implementation and nearby explanation |
| Troubleshooting guide | Error code separated from correction | Symptom, cause and resolution |
| Tables | Header separated from values | Columns, units, row identity and caption |
| Policy document | Exception separated from rule | Requirement, exception, applicability and revision |

The right question is not **“How many characters is an ideal chunk?”** It is **“What unit of evidence will a user need for this class of question?”**

### 2.2 The four competing pressures

Chunking decisions balance at least four considerations:

**Completeness.** Does a chunk contain all details required to interpret an instruction or fact? Very small segments can scatter a useful passage across multiple candidates.

**Selectivity.** Is a chunk focused enough for the retriever to distinguish it from unrelated passages? A giant chunk can combine many topics, diminishing discriminative value and wasting context when returned.

**Cost.** More chunks mean more objects to store, index and possibly embed. Overlap duplicates bytes and frequently repeats text inside the answer context.

**Provenance.** Can the system show exactly which original source span supports the answer? A chunk created by concatenating unrelated source parts must not masquerade as a single contiguous citation.

There is no universally optimal point on this trade-off surface. Actual results depend on the documents, queries, embedding model, retrieval approach, downstream context assembly and evaluation criteria. Pinecone's chunking guide explicitly recommends testing alternatives rather than assuming one size or method is always best [2].

---

## 3. Chunk size is a measurement with units

Many examples describe chunk sizes using numbers such as `500` or `1,000`, but omit **what is being counted**.

A chunk can be limited by:

- **Characters:** simple to count and map to source offsets; not a reliable proxy for model tokens.
- **Tokens:** more relevant to embedding and generation model limits; token counts depend on the tokenizer and model.
- **Words:** intuitive to read, but do not match a model's true context usage.
- **Semantic units:** paragraphs, headings, sections, code functions or table rows; useful structure but variable size.

A rule like `chunk_size=500` is ambiguous until the unit is stated. In our educational implementation, `size=190` means **190 Python Unicode code points**, not 190 bytes and not 190 LLM tokens. For example, the string `Preço` has five Python characters but takes more than five bytes when UTF-8 encoded.

In a later embedding pipeline, measure token length with the **actual embedding model's tokenizer** and ensure each candidate fits the embedding model's limits. Also budget for source metadata and other material that may be added when building the generation prompt.

### 3.1 Why neither tiny nor huge chunks solve everything

Consider this passage:

```text
To authenticate a background service, register its client ID.
Submit the client ID and secret to the token endpoint.
Never put the secret into an incident ticket.
```

A tiny chunk might contain only `client ID` or `token endpoint` and miss the relationship. At the opposite extreme, a chunk combining all OAuth, incident escalation, caching and deployment instructions could include the required sentence but return large amounts of irrelevant material.

A sensible starting policy is therefore a **baseline to evaluate**, not an industry-wide promise of an optimal token count. The source transcript suggests broad heuristic ranges. Those numbers are useful as trial configurations, but the guide will not claim that they guarantee better accuracy across datasets.

---

## 4. Strategy A — Fixed-size chunking

Fixed-size chunking takes a slice of a prescribed length and advances through the document. For character windows, the simplest form is:

```python
text[start : start + size]
```

With zero overlap and a size of 25, the string below is divided at character positions regardless of meaning:

```text
"Escalate the incident after 15 minutes without an acknowledgment."
  -> chunk 0: characters [0:25]
  -> chunk 1: characters [25:50]
  -> chunk 2: characters [50:...]
```

The exact output depends on the source string and length; the important point is that the boundaries are positional, **not linguistic**.

### Advantages

Fixed windows are deterministic, fast, simple to test and useful as a baseline. If you want to isolate the effect of changing size or overlap, fixed-size segmentation is an easy comparison point. Some structured data may already be split into homogeneous small records, in which case a simple limit is sufficient.

### Limitations

A window may split an identifier, sentence, Markdown link, code token or action/threshold pair. Overlap can reduce but not eliminate this issue. Splitting by characters also ignores tokenizer limits: an apparently small slice can still be surprisingly long for a particular model.

In the companion lab:

```python
from chunking import make_record, chunk_record

record = make_record("An incident needs escalation after 15 minutes.")
chunks = chunk_record(record, "fixed", size=20, overlap=5)

for chunk in chunks:
    print(chunk.char_start, chunk.char_end, repr(chunk.text))
```

The output contains real source substrings. Every chunk stores a half-open `[char_start, char_end)` range, so `record.text[chunk.char_start:chunk.char_end] == chunk.text` is a testable invariant.

**When to start here:** baseline experiments, very small datasets, regular source records, or situations where deterministic boundaries and low preprocessing complexity are more important than natural sentence boundaries.

---

## 5. Strategy B — Boundary-aware recursive splitting

Instead of cutting exactly at the window limit, a boundary-aware splitter tries to end a chunk at a meaningful separator. A common priority is:

```text
paragraph break -> line break -> sentence-like delimiter -> word break -> hard limit
```

The intuition is that **larger units are preferable when they fit**. The splitter attempts a coarser boundary and falls back to finer ones as needed. This produces chunks that are often easier to read than raw fixed windows.

The official LangChain `RecursiveCharacterTextSplitter` follows a related principle: it recursively tries an ordered list of separators, typically paragraph breaks, line breaks, spaces and finally individual characters [1]. The precise behavior depends on configuration and version. Notably, **the default separator list does not guarantee sentence-aware splitting**. A sentence-like boundary must be added when that behavior is desired.

### The companion implementation

Our lab includes a compact `recursive` strategy. It searches for separators in order and uses a hard cut if none is available in the later part of the current window. This is **recursive-separator-inspired**, but not a bit-for-bit implementation of LangChain's class. Its intentionally small design makes the boundary decision inspectable.

```python
chunks = chunk_record(
    record,
    "recursive",
    size=190,
    overlap=25,
)
```

For source documents that already contain Markdown headings or blank lines, this approach can preserve more natural units. For irregular extracted PDFs with broken line ordering, however, the same rules might produce fragmented or misleading segments. **A better splitter does not repair a defective parser.**

### A boundary is only helpful when it reflects the document

Suppose text extraction converts every visual line break in a PDF into a newline. Splitting on newlines may fragment sentences that were not semantically separate. A paragraph separator in a properly structured Markdown file is more trustworthy than a newline inserted because a PDF column happened to wrap.

**When to start here:** prose, documentation, Markdown and mixed general text, especially when there are useful separators but no specialized parser for structural elements.

---


> **Pause & retrieve:** Which chunk boundaries could separate a condition from its required action?

## 6. Strategy C — Semantic chunking and a carefully labeled proxy

> **Reading session 2/3 · ~16 min** — Strategy C — Semantic chunking and a carefully labeled proxy. Focus on the examples and confirm the stated limitation before continuing.

A semantic splitter attempts to place boundaries where the **topic or meaning changes**, rather than at an arbitrary size or only at punctuation. For example, a document might have several paragraphs about OAuth credentials followed by paragraphs about Redis caching. An informed segmentation method might group related OAuth paragraphs and start another chunk when caching begins.

One typical implementation evaluates representations of adjacent sentences or paragraphs and splits when a similarity or change score crosses a threshold. In a real embedding-based version, that representation comes from an embedding model; it can sometimes identify related wording that shares few literal terms.

### 6.1 What this lab actually implements

To keep this foundational exercise available without network access or paid services, the lab uses **TF-IDF lexical vectors** and cosine similarity between adjacent paragraphs:

```text
paragraphs
    |
    v
word counts + inverse document-frequency weights
    |
    v
normalized lexical vectors
    |
    v
cosine similarity between neighboring paragraphs
    |
    v
split at low similarity or size cap
```

Call this method **`semantic-proxy`**, not *neural semantic chunking*. It detects changes in **word distributions**, not a general-purpose embedding model's understanding of synonyms or concepts. Two paragraphs about the same topic that use different vocabulary may look unrelated to it. A repeated generic word may also produce a misleading similarity.

The reason to teach this proxy is to expose the **decision process**: group paragraphs when their signals are related, stop when the topic shifts, and respect an upper size bound. The same lab API makes it easy to compare the proxy against fixed and boundary-aware approaches without pretending to have tested neural embeddings.

```python
chunks = chunk_record(
    record,
    "semantic-proxy",
    size=190,
    overlap=25,
    similarity_threshold=0.14,
)
```

The `0.14` threshold is a **fixture-specific teaching parameter**, not a recommended production default. Threshold distributions depend on the representation, text length, corpus and domain. A threshold that works for our TF-IDF proxy cannot be transferred directly to a neural embedding similarity score.

### 6.2 What a genuine semantic implementation would add

A production candidate would tokenize and segment source documents, obtain embeddings of units or windows from a specified model, compute similarities or change scores, choose breakpoints, and validate those breakpoints against an evaluation dataset. The model version, distance metric, threshold, boundaries and runtime costs would be recorded. Different models may require significantly different thresholds.

Keep separate the following related ideas:

- **Structure-aware chunking:** splits at headings, paragraphs, functions or table boundaries inferred from the document's actual syntax or layout.
- **Embedding-based semantic chunking:** uses model representations to detect boundaries or group related content.
- **Contextual Retrieval:** generates or derives additional contextual text for individual chunks before indexing; this is an enrichment technique, not simply another splitting separator [3].
- **Late chunking:** obtains token-level contextual representations using a long-context embedding model and then pools according to chunk spans; it is **not** equivalent to embedding the entire document once and slicing that single document vector [4].

We introduce these distinctions here so they do not become interchangeable buzzwords later. The advanced variants deserve their own later lessons.

**When to evaluate semantic chunking:** when documents have meaningful topic changes that basic separators do not capture and the expected improvement justifies added model complexity, preprocessing time and maintenance.

---

## 7. Overlap — repairing one boundary by repeating another

Overlap repeats the tail of one chunk at the start of the next. If a chunk covers `[0, 100)` and the overlap is 20 characters, a typical next window starts at position 80.

```text
Source:  [====================================================]
Chunk A: [----------------------]
Chunk B:                 [----------------------]
                         ^ overlap ^
```

The goal is to give important context near a boundary another opportunity to appear in a complete chunk. It is not a guarantee. An answer that spans more than the overlap, or crosses a boundary in an unfortunate location, may still be split.

### 7.1 The costs of duplication

Overlap increases the amount of text processed. For a long document with window size `S` and overlap `O`, the approximate number of chunks for a fixed sliding window is:

\[
N \approx 1 + \left\lceil \frac{\max(0, L-S)}{S-O} \right\rceil
\]

Here `L` is the character length and `S - O` is the advance between windows. This is an approximation for uniform fixed windows and does not describe all recursive or semantic strategies.

More chunks can mean additional embedding requests, larger vector indexes, extra duplicate search hits and repeated context passed to an LLM. For high overlap, two results may contain nearly identical passages. That can consume the answer context without increasing the diversity of supporting evidence.

### 7.2 Size and overlap should be tested together

If `overlap >= size`, a naive algorithm might never advance. The lab explicitly rejects that configuration. To compare strategies fairly, report both the nominal chunk limit and actual duplication. Two algorithms with the same `size` and `overlap` can produce different chunk counts because natural boundaries occur at different places.

A practical baseline experiment varies **size and overlap separately** before concluding that an advanced splitting algorithm is necessary.

---

## 8. Provenance: source identity must survive segmentation

A chunk should carry enough information to reconstruct what it represents. This chapter builds on the ingestion contract from `rag.m01.c03`.

A representative emitted chunk includes:

```json
{
  "chunk_id": "<computed digest>",
  "source_id": "orion-runbook",
  "record_id": "<stable record id>",
  "locator": "document",
  "content_sha256": "<full content hash>",
  "strategy": "recursive",
  "ordinal": 2,
  "char_start": 289,
  "char_end": 417,
  "text": "<exact source substring>"
}
```

*The placeholders are illustrative. The lab generates real digests and offsets.*

The main invariant is:

```python
assert chunk.text == record.text[chunk.char_start:chunk.char_end]
```

This is stronger than assuming that a chunk's title or nearby heading accurately describes its source. Exact source offsets allow a downstream process to verify the content and, where supported by the underlying extractor, construct better citations.

### 8.1 Character offsets are not file-byte offsets

Offsets apply to the **normalized extracted `record.text`** from ingestion. They are Python Unicode character positions, not byte offsets in the original PDF, HTML or disk file. A `char_start` of 20 does not mean byte 20 of the original file. Converting back to original file locations requires explicit mappings retained by a suitable parser.

Likewise, a document-level `locator` does not magically become a page-level citation because we know a chunk's string offset. If a PDF parser reported a page, preserve that real page information; otherwise do not invent it.

### 8.2 Stable source IDs and content-aware chunk IDs

The demonstration creates deterministic chunk IDs using the dataset, source ID, record ID, content hash, algorithm version, configuration and source span. Running the same inputs and policy yields the same IDs. Changing the document's normalized content changes the content hash and therefore creates new chunk IDs, which helps downstream systems avoid indexing stale versions as if they were current.

There is an operational trade-off: changing a single character may change many chunk IDs in this simple scheme. More advanced content-defined strategies may reduce unnecessary churn, but they need separate collision, mapping and versioning decisions. Stable IDs alone do not provide a secure index publication protocol.

### 8.3 Never treat source metadata as permission

A chunk inherits source identity and labels from ingestion, but **the presence of a visibility label does not authorize access**. Production retrieval must enforce tenant and user permissions using trusted policy information, not just text carried into an index. A duplicated chunk can still expose restricted content if retrieval scope is incorrect. That security boundary is not implemented in this small lab.

---

## 9. The lab: three strategies on the same corpus

The included fixture is a fictional technical guide with OAuth2 instructions, incident escalation requirements and Redis cache operations. All content is synthetic. The experiment fixes the source document and compares three segmentation policies with the same nominal maximum size (`190` characters) and overlap (`25` characters).

Run from the extracted laboratory directory:

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

The demonstration uses actual Python substring operations and actual TF-IDF calculations; it does not call an embedding service or LLM.

### 9.1 Observed results from the included fixture

| Strategy | Chunks | Average characters | Duplicated characters | Uncovered non-space characters | Escalation sentence intact? |
|---|---:|---:|---:|---:|---|
| Fixed | 8 | 170.4 | 175 | 0 | Yes |
| Recursive-style | 10 | 141.3 | 225 | 0 | Yes |
| Semantic-proxy | 11 | 124.5 | 181 | 0 | Yes |

These values were produced by running the supplied lab on its included fixture and configuration. They are **illustrative measurements of segmentation**, not Recall@k, nDCG, MRR or answer-accuracy scores.

All three strategies retained the entire selected escalation sentence inside at least one chunk. The recursive-style strategy created **more chunks and more duplicated characters** than fixed windows for this configuration; it did not automatically perform better. The proxy produced even more chunks. This is a valuable outcome: **the purpose of evaluation is to discover results, not to validate our favorite algorithm.**

### 9.2 What the reported checks mean

**`uncovered_nonspace`** counts non-whitespace characters from the source that were not included in any emitted chunk. A value of zero is a correctness check for coverage. It does **not** guarantee that each chunk can be retrieved.

**`duplicated_characters`** compares the total emitted chunk length with the number of distinct source character positions represented. It captures mechanical redundancy due to overlap. It does **not** directly equal token cost or index storage cost.

**`evidence_whole_in_one_chunk`** checks whether a manually identified character span is contained in at least one emitted chunk. It is an **evidence-containment test for a known passage**, not a model-generated relevance judgment.

**`chunk_count`** and **`avg_characters`** help quantify index granularity. Lower is not automatically better; larger chunks might hold more context while being harder to rank precisely.

### 9.3 Integrating with Chapter 03

The preceding chapter can produce an actual local ingestion catalog in JSON. This chapter's CLI can consume that catalog without losing logical source IDs, record IDs, content hashes and locators:

```bash
python chunking.py \
  --catalog path/to/catalog.json \
  --output output/ingested-chunks.json \
  --strategy recursive \
  --size 220 \
  --overlap 30
```

The CLI validates that the normalized text still matches the stored SHA-256 digest. It is a **content-integrity check**, not an authenticity proof or authorization system. The output is a JSON chunk catalog for inspection—not a searchable vector index.

### 9.4 Testing a broken reference on purpose

This chapter's required knowledge check is to reproduce a boundary failure:

1. Construct a short document with a dependent statement, such as “If the incident lead acknowledges within 15 minutes, do not escalate; otherwise escalate.”
2. Set a very small fixed chunk size and no overlap so that the condition and action are split.
3. Use `coverage_report(record, chunks, evidence=(start, end))` to test whether your entire evidence span is contained in one chunk.
4. Increase overlap or switch to a structure-aware split and check the result again.
5. Explain whether the new strategy actually preserved the passage, and what additional retrieval experiment would still be needed.

This exercise connects an architectural failure to a precise source range instead of relying on anecdotes about model quality.

---


> **Pause & retrieve:** Why is overlap coverage not proof of better retrieval quality?

## 10. Engineering decisions: how to select a baseline

> **Reading session 3/3 · ~15 min** — Engineering decisions: how to select a baseline. Focus on the examples and confirm the stated limitation before continuing.

| Situation | First experiment | Why | Main risk |
|---|---|---|---|
| Small regular records | Fixed-size, low/no overlap | Easy baseline and predictable size | Artificial cuts at record boundaries |
| Prose or technical Markdown | Boundary-aware recursive-style | Respects useful separators | Extracted layout may introduce bad separators |
| High-value topic-oriented corpus | Compare structure-aware and embedding-semantic methods | May preserve coherent concepts | Embedding cost and model-dependent thresholds |
| Codebase | Function/class or syntax-aware splitting | Preserves executable units | Naive character cuts break code relationships |
| Tables and forms | Structure-aware table/field extraction | Retains row/header meaning | Flattened text can misrepresent values |
| Cross-paragraph reasoning | Parent-child retrieval or context-enrichment experiment | Retrieves local relevance with larger supporting context | More storage and context management |

This table provides **candidates for evaluation**, not universal recommendations. If fixed windows achieve the required quality at low cost, a more elaborate splitter may be unnecessary.

### 10.1 Do not change every variable at once

Imagine the hybrid retrieval system improves after you simultaneously change the chunk size, overlap, embedding model and reranker. You cannot then identify which change caused the improvement. Define an experiment that keeps all other variables fixed:

```text
Experiment A: fixed, 190 chars, 25 overlap
Experiment B: recursive-style, 190 chars, 25 overlap
Experiment C: semantic proxy, 190 chars, 25 overlap
```

This chapter evaluates segmentation properties only. Later experiments must replace the lexical proxy with a real model where required and test retrieval against labeled queries. Change one factor at a time when diagnosing causes; once you understand individual effects, study useful combinations.

### 10.2 The bridge from mechanical checks to retrieval metrics

An engineer needs different metrics at different stages:

| Stage | Example check | What it tells you |
|---|---|---|
| Ingestion | Source record hash matches | Extracted text has not changed unexpectedly |
| Chunking | No missing source characters | No information was mechanically dropped |
| Chunking | Evidence contained in one chunk | Known fact span survives a specific split |
| Retrieval | Recall@k / MRR / nDCG | Relevant evidence ranks well for labeled queries |
| Answering | Correctness / faithfulness / citation support | Responses use and represent evidence appropriately |
| Operations | Latency, index size, embedding tokens and cost | System meets operational constraints |

A zero-loss splitter can still create terrible retrieval units. Conversely, excellent top-k retrieval does not guarantee a faithful answer. These checks are complementary and should never be presented as interchangeable.

---

## 11. Production considerations

### 11.1 Version the policy and reindex intentionally

Chunking is part of an index's schema. Record the splitter type, version, size units, overlap, tokenizer if relevant, embedding model and other parameters. If any of these change, consider whether stored vectors and citations need to be rebuilt. An index containing a mixture of incompatible policies may be difficult to debug and evaluate.

Production rollouts should build a new index or partition, validate it on a fixed evaluation set, and only then switch readers. If quality degrades, the system should be able to return to a known version. The lab writes local JSON and **does not** implement an atomic rollout or distributed migration.

### 11.2 Preserve document hierarchy

Headers, section paths, page labels, code symbols and table captions help a chunk retain meaning. Do not prepend fabricated headings to fix missing context. If a header is added as metadata or enrichment, record that it was derived and distinguish it from exact source text.

Document structures are heterogeneous. PDF line breaks may not be paragraphs; Markdown code fences should not be split as if every line were independent prose; legal exceptions may be far from the rules they modify. Content-type-aware policies are often worth evaluating for these cases.

### 11.3 Index size and cost

Overlap expands the number of units to index and may repeat similar results in retrieved context. Track total source characters, chunk count, duplicated characters, embedded tokens, index size and per-query context tokens. Measure tokens with the actual downstream tokenizer rather than converting characters using a single hard-coded ratio.

### 11.4 Deletion, access control and data retention

A source update should invalidate or replace chunks from the prior content version. A source deletion or permission revocation must propagate to every index or cache that could return those chunks. A digest is an identifier, not an access-control policy. This chapter's local JSON artifacts should not be exposed as a public search endpoint containing private data.

### 11.5 Failure modes to monitor

Watch for unexpectedly empty chunks, sudden increases in chunk count, giant outlier chunks, excessive duplication, missing source locators, unstable IDs, malformed Unicode, broken code blocks and evidence fragments that repeatedly fail containment checks. Monitoring these indicators will not replace retrieval evaluation, but it can detect ingestion and segmentation defects earlier.

### 11.6 Avoid overclaiming advanced techniques

The original course transcript introduces late chunking, semantic chunking and contextual retrieval and contains strong ranking and percentage claims. These are **instructor-provided heuristics**, not universal measurements. In particular, genuine late chunking pools contextualized **token-level embeddings after encoding a longer sequence** [4]. It is not implemented in this lab. We will evaluate such techniques with reproducible datasets when their prerequisites are covered, rather than carrying over unverified percentage improvements as facts.

---

## 12. Knowledge check and exercises

### Check A — Concepts (foundational)

1. Why can a complete source document yield incomplete retrieved evidence?
2. Why does an overlap of 20 characters not guarantee that a 100-character instruction survives a split?
3. Explain the difference between chunking by characters and constraining a model's input by tokenizer tokens.
4. Does a TF-IDF cosine similarity threshold have the same meaning as the same numeric threshold from a neural embedding model? Why not?
5. What does a zero `uncovered_nonspace` result prove, and what does it not prove?
6. Why can a chunk have an exact character offset but still lack a trustworthy PDF page citation?

### Check B — Hands-on (required)

Run the lab with its default synthetic fixture. Save the test log and the three JSON outputs. Choose an instruction or condition from the guide and identify its exact character span. Compare evidence containment for at least three policies, including **one failure-producing configuration**. Explain which boundaries caused the failure and whether overlap or separators fixed it.

### Check C — Engineering trade-off (required)

A corpus consists of Markdown API references, copied PDF support manuals and incident runbooks. The product team requests *“semantic chunking everywhere because it is more advanced.”* Write a 250–400 word decision note proposing:

- a baseline policy per source type;
- what must be validated in ingestion first;
- which two controlled chunking experiments you would run;
- how you would measure evidence recall later;
- what storage, citation and permission risks you would monitor.

### Extension (optional)

Replace the lexical topic-change proxy with an embedding model **in a separate experimental branch**. Record the model name/version, preprocessing, threshold selection and query dataset. Compare boundaries and actual retrieval results with the simpler baselines. Do not mix a new embedding model and a new chunking policy in the same first comparison.

### Completion criteria

A student completes the chapter when they can: (a) reproduce a real boundary failure; (b) demonstrate that every emitted chunk corresponds to an exact input record span; (c) explain the evidence and limits of the three included strategies; and (d) justify a conservative chunking baseline and measurement plan without claiming unsupported accuracy gains.

---

## 13. Glossary

| Term | Working definition |
|---|---|
| Chunk | A bounded segment made available as one retrieval/context candidate |
| Chunk boundary | The point at which one segment ends and another begins |
| Overlap | Source characters or tokens deliberately repeated across adjacent segments |
| Evidence containment | Whether an entire known supporting span exists in at least one chunk |
| Provenance | Identifiable origin and locator information connecting a chunk to its source |
| Recursive separator splitting | Preference for larger structural separators with fallback to finer ones |
| Semantic boundary | A split informed by a signal of topic or meaning change |
| Lexical TF-IDF proxy | A word-frequency representation used here to illustrate topic-change signals, not neural semantics |
| Late chunking | Pooling contextualized token-level representations into chunk embeddings after longer-context encoding |

---

## 14. References and source notes

The original learning-source transcript **`Production-RAG.txt`** motivates the examples of fragmented OAuth information, fixed/recursive/semantic segmentation, overlap, document-type considerations and late chunking (especially the discussion around **29:00–48:00**). It is a teaching source, **not** an independently verified benchmark. Its recommendations were reorganized and qualified for this guide.

**Independent technical references checked for this chapter:**

1. **LangChain — RecursiveCharacterTextSplitter reference and examples.** Actual separator behavior and API distinctions: https://reference.langchain.com/python/langchain-text-splitters/character/RecursiveCharacterTextSplitter and https://github.com/langchain-ai/docs/blob/main/src/oss/integrations/splitters/recursive_text_splitter.mdx
2. **Pinecone — Chunking Strategies for LLM Applications.** Engineering considerations and evaluating competing chunking configurations: https://www.pinecone.io/learn/chunking-strategies/
3. **Anthropic — Contextual Retrieval.** Enriching document chunks with context for retrieval: https://www.anthropic.com/research/contextual-retrieval
4. **Günther et al. — Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models.** Token-level contextualization and pooling distinction: https://arxiv.org/abs/2409.04701 and https://jina.ai/news/late-chunking-in-long-context-embedding-models/
5. **Hugging Face — Advanced RAG cookbook.** Applied recursive chunking, chunk overlap and retrieval experiments: https://huggingface.co/learn/cookbook/advanced_rag

**Lab implementation note:** The provided fixed, recursive-style and semantic-proxy algorithms are teaching implementations in Python's standard library. They are not wrappers around LangChain, production-ready layout-aware splitters, or paid API calls. The example metrics were generated using the fixture bundled with this chapter and are not external benchmark results.

---

## Next chapter

**`rag.m01.c05` — Embeddings, Similarity and Representation.** We will transform chunks into searchable numerical representations, distinguish cosine similarity from probability and examine why seemingly related vectors can still return the wrong evidence.
