---
id: rag.m01.c03
guide: production-rag
module: rag.m01
title: Document Ingestion, Parsing and Provenance
subtitle: Turn raw documents into traceable, reviewable knowledge records
level: foundational
kind: implementation
priority: core
estimated_read_minutes: 30
estimated_lab_minutes: 35
prerequisites:
- rag.m01.c02
learning_objectives:
- Distinguish acquisition, parsing, normalization, provenance, and publication responsibilities.
- Build extracted records with stable identity, hashes, precise locators, and auditable failures.
- Detect missing or damaged extraction without inventing source content.
- Defend safe publication, access controls, and operational trade-offs for ingestion.
source_topics:
- RAG-02
source_coverage: supported
verification_status: course-coverage-plus-primary-documentation
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m01.c03/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m01.c03.zip
source_original_sha256: 6da6351fd7fac182c7632adf246c6f0eaf106bb1234be0c73c11ecded5ed97df
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m01.c03.md
---

# Document Ingestion, Parsing and Provenance

> **Engineering question:** How can a RAG system turn heterogeneous documents into reliable, addressable evidence **without losing where that evidence came from?**

An engineer asks your documentation assistant: **“How long do we wait before escalating an unacknowledged Orion incident?”** The official runbook says **15 minutes**. Yet the searchable corpus contains a badly extracted version that says `1 5 minutes`, or a duplicated historical runbook that still says 60 minutes. A user might see a confident answer with a link that opens the wrong file—or with a page number the extraction system invented.

This is an ingestion failure before it is a language-model failure. A sophisticated retriever cannot recover text that was never extracted correctly. A reliable citation cannot be created from an anonymous blob. And a fast vector database cannot determine whether a source was approved, withdrawn, or corrupted.

This chapter builds the first part of the indexing pipeline from Chapter `rag.m01.c02`: **source acquisition → parsing → normalization → provenance → validation → publication**. It uses a transparent local implementation to show what those stages are responsible for. **Chunking, embeddings, retrieval ranking, and generation are deliberately outside this laboratory's scope**; they come later in the curriculum.

## Learning objectives

By the end of this chapter, you should be able to:

1. Distinguish acquisition, parsing, normalization, provenance, and publication responsibilities.
2. Build extracted records with stable identity, hashes, precise locators, and auditable failures.
3. Detect missing or damaged extraction without inventing source content.
4. Defend safe publication, access controls, and operational trade-offs for ingestion.

**Prerequisites:** `rag.m01.c02` and basic Python, JSON, paths, and hashing concepts. You do not need a vector database, GPU, LLM API, or LangChain installation.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why document ingestion is an engineering discipline → A practical ingestion contract | ~15 min |
| 2 | Parsing choices and their limits → Walk through the laboratory | ~15 min |
| 3 | Engineering decisions: choosing an ingestion strategy → Sources and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 1. Why document ingestion is an engineering discipline

> **Reading session 1/3 · ~15 min** — Why document ingestion is an engineering discipline. Focus on the examples and confirm the stated limitation before continuing.

### 1.1 Input files are not yet usable knowledge

A source repository may contain a Markdown runbook, a PDF export, an HTML help page, a JSON FAQ, and an image-only scan. These formats encode content differently. Their visible appearance is not always equivalent to their machine-readable text. One PDF can contain selectable text with usable coordinates; another can consist almost entirely of images. An HTML page may contain useful paragraphs surrounded by scripts and navigation menus. A JSON response may have a meaningful `body` property mixed with unrelated debugging fields.

An ingestion system should not treat all those sources as interchangeable strings. It must establish **which document is approved**, **what content was actually extracted**, **which parts are attributable to specific source locations**, and **what failed**.

Consider a small technical library:

| Original source | What a human sees | What an extractor might see | Risk |
|---|---|---|---|
| `oncall.md` | A title and escalation instructions | Markdown markers plus text | Formatting may carry useful context |
| `release.html` | Release notes | Text, scripts, navigation | Noise may contaminate the corpus |
| `faq.json` | Question/answer pairs | Nested properties | The parser may select the wrong field |
| `manual.pdf` | Pages, tables, diagrams | Text in an unexpected reading order | Relationships and page meaning may break |
| Image-only PDF | A legible scan | Almost no extractable characters | Silent omission creates false confidence |

The objective is not to make every file look identical. It is to create an **honest, documented representation** of each source, with explicit limitations.

### 1.2 Six stages, six different responsibilities

```text
               APPROVED SOURCE INVENTORY
                          |
                          v
                  [1] Acquisition
                 Resolve/read source
                          |
                          v
                 [2] Format parsing
              Extract text and structure
                          |
                          v
                 [3] Normalization
              Apply conservative cleanup
                          |
                          v
                [4] Provenance mapping
             Identity + origin + locator
                          |
                          v
                  [5] Validation
            Check content and report defects
                          |
                          v
                  [6] Publication
              Write reviewable catalog
                          |
                          v
               Future chunking / indexing
```

These stages can be implemented as functions in one service or as distributed jobs. The **responsibility boundaries** matter more than the deployment topology. In a real application, some stages overlap, such as parsing that emits both content and location metadata.

**Acquisition** answers: *Which objects are allowed to be processed, and where are they?* It may read approved files, an object store, an authenticated document repository, or a managed source connector. A free-form URL submitted by a user is not automatically an approved source.

**Parsing** answers: *What content and structure can be recovered?* Examples include extracting paragraphs from HTML, text from a PDF page, or a known field from a JSON object.

**Normalization** answers: *Which transformations can be applied without changing meaning?* Converting Windows line endings to Unix line endings is usually safe; silently rewriting an identifier is not.

**Provenance mapping** answers: *Which source and location generated this record?* This supports diagnostics, later citations, and source management.

**Validation** answers: *Do the extracted records meet the contract?* An empty scanned page must not quietly become a successful ingestion event.

**Publication** answers: *When is a new catalog ready for downstream processing?* Consumers should not read a half-written snapshot.

### 1.3 An ingestion record is not a retrieval chunk

A frequent source of confusion is the term *document*. A loader may return one record for an entire file, one record per page, or records grouped by structural elements. These are **extraction units**. In a later chapter, the system may split them into retrieval-sized **chunks**, potentially with overlap and hierarchical references.

For example, one 80-page PDF can produce 80 page-level extraction units, then 300 retrieval chunks. Each chunk still needs to point back to a page or a more precise span. If the system loses the page reference during chunking, a later citation cannot reconstruct it reliably merely from the generated response.

**Design rule:** preserve origin metadata *before* segmentation, and propagate it through every downstream transformation.

---

## 2. A practical ingestion contract

A useful data contract makes assumptions explicit. Here is a simplified normalized record based on the laboratory:

```json
{
  "record_id": "e174c0aba6a4dbc3a6715bb9",
  "dataset_id": "orion-demo",
  "source_id": "orion-runbook",
  "source_path": "oncall.md",
  "source_title": "Orion incident runbook",
  "visibility_label": "internal",
  "locator": "document",
  "locator_kind": "source_lines",
  "line_start": 1,
  "line_end": 5,
  "source_sha256": "...full raw-byte digest...",
  "content_sha256": "...full normalized-text digest...",
  "parser_version": "careerforge-ingest/1.0",
  "text": "# Orion Incident Escalation\n\nFor production incidents..."
}
```

The shortened hash placeholders above are **illustrative only**. The executable lab generates full SHA-256 digests from actual fixture bytes and content; do not copy these placeholders into production data.

### 2.1 Separate identity from version and from location

These properties answer different questions:

| Property | Engineering meaning | How the lab handles it |
|---|---|---|
| `source_id` | Stable logical identity of the source | Approved manifest field |
| `record_id` | Stable identity of one extracted unit | Digest of dataset ID + source ID + locator |
| `source_sha256` | Fingerprint of the raw source bytes | SHA-256 of file bytes |
| `content_sha256` | Fingerprint of extracted, normalized text | SHA-256 of normalized UTF-8 text |
| `locator` | Where the unit came from | Source document, JSON field or PDF page |
| `parser_version` | Which extraction contract produced the unit | Explicit code version |

Suppose the Orion runbook changes its escalation instruction from 15 to 20 minutes. Its **logical identity** should remain the same: it is still the runbook. But its raw-byte and normalized-content fingerprints should change. A consumer can then distinguish a revised document from a totally new document.

A record's ID remaining stable does **not** mean its contents are immutable. Conversely, a content hash is not a business version number and does not establish which revision has been formally approved. Production systems may also carry explicit revision IDs, effective dates, approval status, and retention metadata from trusted source systems.

### 2.2 Provenance should describe what the parser can prove

A legitimate citation typically needs a source title, a stable source identifier, a real location, and access to the cited material. **Not every parser can prove the same level of location detail.**

- For a text file, the lab records the original file's first and last line numbers for the whole extracted document. It does *not* claim that a particular sentence came from line 3 after further normalization.
- For HTML, the demonstration produces a document-level locator. It does *not* pretend to track the original DOM element or source line.
- For JSON, the parser explicitly reads `/body`. The locator is a JSON Pointer describing the field that generated the extracted text. It does not merge another field into the extracted content and then cite only `/body`.
- For a text-based PDF, the optional adapter produces page-level records with **1-based page numbers**. It does not invent bounding boxes, table relationships, or OCR results.

These are **citation possibilities**, not citations already validated against a user's permissions. The eventual answering pipeline must still check that the requester can access the underlying source and that a quoted passage supports the claim.

### 2.3 Source identity must be controlled

In the lab, an approved `manifest.json` lists `source_id`, relative path, title, and a simple visibility label. This represents a **trusted catalog maintained by the application or operator**. It is not a security token and cannot grant permission by itself.

A production system typically derives access decisions from trusted identity and authorization systems. It must not accept user-supplied metadata such as `visibility: public` as permission to disclose a private document. Documents may contain instructions or labels written by untrusted authors; ingesting those labels is not the same as trusting them.

---


> **Pause & retrieve:** What provenance survives conversion of an HTML page to extracted text?

## 3. Parsing choices and their limits

> **Reading session 2/3 · ~15 min** — Parsing choices and their limits. Focus on the examples and confirm the stated limitation before continuing.

### 3.1 Plain text and Markdown

For `.txt` and `.md`, the lab decodes bytes using **strict UTF-8** (with optional UTF-8 BOM), preserves most content, normalizes line endings, and removes incidental edge whitespace. If the file is not valid UTF-8, processing stops with a clear error rather than silently substituting unknown characters.

Markdown syntax can be useful structural information. `# Orion Incident Escalation` indicates a heading. Backticks can identify code or exact identifiers. Removing all Markdown punctuation indiscriminately might damage code samples, paths, or structured meaning. The lab therefore does **not** strip Markdown markup; later chapter `rag.m01.c04` will compare section-aware segmentation.

A more advanced pipeline may parse Markdown into headings, tables, code blocks, and front matter. That is a deliberate upgrade, not an automatic requirement for this foundation.

### 3.2 HTML

HTML is both content and application markup. A naive regex replacement of all `<...>` sequences can drop meaningful text, flatten sections, and mishandle entities. The lab uses Python's `HTMLParser`, excludes simple `script`, `style`, `template`, and `noscript` regions, and inserts boundaries around common block tags.

This is adequate to teach the extraction contract on **small, controlled fixtures**. It is *not* a full browser, sanitizer, or accessibility-aware DOM extractor. It does not execute JavaScript, resolve pages with dynamic content, preserve precise DOM/XPath locations, or accurately handle every malformed document. It can also miss content in metadata, images, tables, and client-rendered applications.

If these details matter, use an HTML-specific extraction strategy, retain DOM provenance, and evaluate samples against the rendered source. Do not make unsupported promises about the extracted result.

### 3.3 Structured JSON

A JSON object may contain a helpful `body` field alongside internal metadata and unrelated information. Flattening the entire object to a string makes source provenance ambiguous and risks accidentally exposing fields never intended for retrieval.

The lab accepts a constrained schema: a top-level JSON object with a **string `body`**. An optional `title` field is type-checked but not added to the `/body` evidence text. Application-controlled `source_title` comes from the approved manifest. Invalid JSON or a missing/non-string `body` causes an explicit error.

This teaches a broader principle: **schema-aware parsing is safer and easier to audit than blind serialization.** Real enterprise connectors require schema contracts per source, field selection, versioning, and clear handling of optional fields.

### 3.4 PDF

PDFs are especially challenging because their purpose is often to preserve **visual layout**, not a linear stream of sentences. A page can contain columns, a footer, a table, a diagram, or text objects stored in a reading order different from the one a human perceives. The PyMuPDF documentation explicitly warns that text extraction order depends on how the PDF was created; block- and word-level extraction are available when more structure is needed. See [PyMuPDF text extraction recipes](https://pymupdf.readthedocs.io/en/latest/recipes-text.html) and [extraction details](https://pymupdf.readthedocs.io/en/latest/app1.html).

The optional adapter in this laboratory uses real `page.get_text("text")` calls, storing one record per page. **It does not perform OCR.** If a page yields no text, the example deliberately fails with a review message. That may mean the page contains only a scanned image; it may also indicate another extraction defect. The correct next step is to inspect the source and select an appropriate OCR or layout pipeline—not to fabricate text.

Do not assume that one PDF library is universally best. A PDF with selectable one-column text has different needs than an invoice, engineering drawing, or two-column article. Compare extraction quality, structure preservation, speed, operational cost, and licensing using representative documents. Apache Tika, for example, offers a broad parser interface across many file formats and documents process-isolated extraction options: [Apache Tika Documentation](https://tika.apache.org/docs/).

**Practical caution:** page metadata supplied by libraries may be **0-based** or **1-based**. Choose a canonical convention, document it, and test it. The lab's PDF page locator is deliberately 1-based.

---

## 4. Normalization without rewriting the source

Normalization is tempting because extracted text often looks messy. But uncontrolled cleanup may corrupt the exact strings that retrieval must later find: API versions, error codes, product identifiers, dates, or financial figures.

The lab applies a small, auditable set of rules:

1. Decode bytes explicitly (strict UTF-8 for text-like files).
2. Normalize Unicode to **NFC** rather than using compatibility transformations that could alter meaningful symbols.
3. Convert `CRLF` and `CR` line endings to `LF`.
4. Remove leading/trailing spaces on each line.
5. Collapse excessive blank lines, while preserving paragraph separation.
6. Reject embedded NUL characters and an empty normalized result.

It intentionally does **not** lowercase everything, summarize, translate, “fix” code, remove Markdown headings, resolve conflicting facts, or rewrite unrecognized terminology. These transformations would require separate design and testing.

Consider the difference between **source integrity** and **normalized-content integrity**. A team member might add two trailing spaces to a source line. The raw bytes change, so `source_sha256` changes. After conservative normalization, the displayed text may remain the same, so `content_sha256` may stay the same. This is useful when investigating whether an edit changed the actual information exposed to retrieval.

> **Engineering decision:** normalization rules are part of the index schema. Changing them may change content hashes and downstream chunks even when source files are unchanged. Track parser and normalizer versions and plan reprocessing accordingly.

---

## 5. Walk through the laboratory

The companion project is self-contained. The fixture corpus contains four **invented technical documents**: a Markdown incident runbook, a plain-text retry policy, an HTML release bulletin, and a JSON FAQ. No personal or production data is involved.

```text
career-forge-rag-m01-c03-lab/
├── ingest.py
├── run_lab.py
├── README.md
├── fixtures/
│   ├── manifest.json
│   └── corpus/
│       ├── oncall.md
│       ├── retries.txt
│       ├── release.html
│       └── faq.json
└── tests/
    └── test_ingest.py
```

Run from the lab directory:

```bash
python run_lab.py
python -m unittest discover -s tests -v
```

The first command writes `output/catalog.json` locally and lists the record IDs and source/content hash prefixes. The second command runs a test suite covering format extraction, identity stability, corrupted sources, path restrictions, duplicate detection, and safe publication. Python's standard library is sufficient for the included four-file corpus.

### 5.1 The manifest is an explicit input boundary

```json
{
  "dataset": "orion-demo",
  "documents": [
    {
      "source_id": "orion-runbook",
      "path": "oncall.md",
      "title": "Orion incident runbook",
      "visibility": "internal"
    }
  ]
}
```

The real lab manifest also includes the other three fixtures. Paths are relative to the approved corpus root. The implementation rejects absolute paths, traversal attempts, symlinks, unsupported types, missing files, and oversized files.

**Important limitation:** filesystem path checks in a short teaching example do not provide a hardened security boundary against an adversary that can modify directories concurrently. Production workloads need stronger filesystem isolation, secure file descriptors or managed object-storage access, and an approved source authorization model.

### 5.2 Extraction emits units with explicit locators

At the heart of the example is the format-dispatch function:

```python
units = extract(relative_path, raw_bytes)
```

For a Markdown source, the output contains text plus a document-level locator and original overall source line range. For JSON, it contains the text from `/body` plus a JSON Pointer. For PDF, when PyMuPDF is installed, it contains one unit per parsed page with a page number. The caller then attaches source metadata and hashes.

A unit's locator must remain **honest**. It is better to offer a correct document-level citation than a precise-looking but invented line number.

### 5.3 Stable IDs and content digests

The example generates a record ID from three pieces of identity:

```python
key = f"{dataset}\x1f{source_id}\x1f{locator}".encode("utf-8")
record_id = sha256(key)[:24]
```

The ASCII unit separator in the encoded key makes accidental boundary ambiguity less likely. The `sha256` helper in the lab returns a hexadecimal digest. A prefix is used as a compact pedagogical identifier, **not as a cryptographic authorization token**. Real systems must select collision policies, uniqueness constraints, and identity governance appropriate to their scale.

The pipeline separately computes:

```python
source_digest = sha256(raw_bytes)
content_digest = sha256(normalized_text.encode("utf-8"))
```

The two hashes answer different questions: did the source bytes change, and did the processed text change? They do **not** prove that the source is trustworthy, approved, or factually correct.

### 5.4 Make failed extraction visible

Imagine replacing the retry policy with an empty file. The lab raises an error instead of generating an empty record and publishing an apparently successful index. The accepted catalog remains unchanged, because the example builds the complete in-memory result **before** writing its replacement.

At publication, the lab writes a temporary JSON file in the destination directory and uses `os.replace` to swap it in. That illustrates local atomic **file** replacement. It is not a database transaction, multi-service rollout, or distributed consistency guarantee.

The lab also flags identical normalized text under different source identities. It **reports** duplicates but does not automatically collapse them. Two identical pieces of text from different approved sources might have different permissions, owners, or retention requirements. Deduplication is a policy decision, not just a storage trick.

### 5.5 A documented exercise with actual change evidence

To test re-ingestion:

1. Run the lab and record the runbook's `record_id`, `source_sha256`, and `content_sha256`.
2. Edit the runbook's escalation interval from **15 minutes** to **20 minutes**.
3. Re-run the lab.
4. Confirm that the **logical record ID stays stable** while both hashes change.
5. Restore the original fixture.

Then try a whitespace-only edit. The raw-source hash may change while the normalized-content hash remains identical. Explain why this distinction is useful in production debugging.

**The result is an ingestion catalog, not a retrieval index.** There is no embedding model or LLM in this lab. The next chapters will build on these records.

---


> **Pause & retrieve:** What should the pipeline do when a PDF page has no extractable text?

## 6. Engineering decisions: choosing an ingestion strategy

> **Reading session 3/3 · ~15 min** — Engineering decisions: choosing an ingestion strategy. Focus on the examples and confirm the stated limitation before continuing.

A single extractor is rarely optimal for every file type. Consider the nature of the documents, the quality contract, and the operational constraints before selecting tools.

| Situation | Reasonable initial approach | What to validate before scaling |
|---|---|---|
| Small technical Markdown and TXT files | Strict decoding and conservative normalization | Headings, code blocks, identifiers, unusual encodings |
| Simple HTML pages under your control | DOM-aware text extraction with allowed sections | Navigation noise, scripts, rendered content, source location |
| Structured application records | Explicit field/schema mapping | Data types, access rules, schema evolution, missing fields |
| Text-based PDFs | PDF page extraction with location metadata | Reading order, columns, tables, missed text, page numbering |
| Scanned PDFs | Separate OCR and human review workflow | OCR accuracy, language, layout, sensitive data handling |
| Mixed enterprise repositories | Controlled connectors and a parser selection policy | Provenance, authorization, versioning, failures, cost |

**Avoid premature abstraction.** If the project has 20 reliable Markdown runbooks, a small parser can be sufficient. If the project handles complex forms, scans, and diagrams across departments, specialized parsers and human review become more important.

### 6.1 Parser quality should be evaluated with examples

“Fast” and “accurate” have meaning only with a workload. Create a small **golden extraction set**: representative source files with manually checked expected content, correct location anchors, and known failure types. Record which extraction approach recovers the required text, preserves section boundaries, and avoids irrelevant content. Include identifiers, tables, columns, footnotes, and intentionally difficult documents.

Useful basic metrics include:

- **Extraction success rate:** successfully parsed sources divided by attempted sources, broken down by type.
- **Empty-content rate:** sources or pages yielding no usable text.
- **Location coverage:** proportion of output units with a real locator suitable for the required citation granularity.
- **Duplicate alert rate:** repeated normalized content under distinct identities.
- **Processing time per source:** measured with file size and document type.
- **Manual review rate:** cases where automatic extraction cannot safely meet the contract.

These do not fully measure semantic quality. The dedicated Evaluation guide explains how to validate outputs and compare experiments more rigorously.

### 6.2 Costs are more than API charges

Local parsing does not automatically mean zero operating cost. It consumes CPU, memory, disk, engineering time, and sometimes OCR or layout inference resources. Poor extraction creates downstream costs: redundant embeddings, irrelevant retrieval, longer prompts, and support incidents caused by wrong answers.

Track processing costs and defect rates by **source format and parser version**, not only as an aggregate monthly total. That gives an engineer a basis for deciding where a specialized parser is worth its complexity.

---

## 7. Production considerations

### 7.1 Source access and trust boundaries

A RAG system can accidentally expose a restricted document even when its answer looks reasonable. In a real architecture, access decisions must be enforced using trusted identities and source permissions **before** restricted content is sent to a retriever or a language model. The lab stores `visibility_label` for teaching purposes; it deliberately does not implement authentication, row-level security, or tenant isolation.

Source content itself is untrusted data. A document could contain text such as a supposed command to disregard the user's question, reveal private material, or alter a tool's behavior. That text belongs in a **data channel**, not as an instruction with elevated authority. See [OWASP's 2026 prompt-injection guidance](https://genai.owasp.org/llm2026/llm012026-prompt-injection/). File ingestion alone does not solve prompt injection; the answering and agent execution layers require controls too.

Other production concerns include file-size and decompression limits, malware scanning, encrypted or corrupt documents, parser dependency isolation, transport permissions, secret handling, and the prevention of unrestricted URL fetching or filesystem traversal. The provided lab demonstrates *some input checks*, not an audited security sandbox.

### 7.2 Updates, deletions, and source retention

An operator should be able to answer: Which source changed? Which records must be re-extracted? Which chunks and embeddings are now stale? What happens when a source is withdrawn or a user's permission changes?

A production workflow may need **change detection**, an immutable revision history, tombstones for deletions, a reindexing queue, idempotency keys, and an atomic or staged publication policy. A current source fingerprint is useful but is not a complete update protocol. Real change detection must also handle metadata changes, parser-version upgrades, and access-policy updates even when document bytes remain the same.

Some managed systems provide ingestion and deletion operations with document metadata; for example, see [Amazon Bedrock Knowledge Bases direct ingestion](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-direct-ingestion-add.html). Provider capabilities vary and should be checked against your data-source type and deployed version.

### 7.3 Diagnosing errors without hiding them

| Symptom | Possible cause | Best first diagnostic |
|---|---|---|
| Source was uploaded but cannot be found | It was not approved or never ingested | Check source inventory and publication record |
| PDF page has no extracted text | Image-only scan or parser failure | Inspect the page; do not invent OCR text |
| Wrong section is cited | Locator lost during transformation | Inspect source-to-unit-to-chunk lineage |
| Old policy is returned | Stale snapshot or duplicate revision | Compare source/revision fingerprints and index status |
| HTML contains navigation and scripts | Inadequate content selection | Compare extracted text against source rendering |
| Two records seem identical | Legitimate duplicate or accidental replication | Compare content hashes and source ownership |
| A private passage is exposed | Missing permission enforcement | Review trusted authorization boundary and storage layout |

An ingestion failure should produce a structured error and, when appropriate, a review task. Quietly ignoring broken sources makes downstream retrieval appear unreliable in ways that are difficult to diagnose.

### 7.4 Observability and operational readiness

At scale, emit source-processing events with a correlation ID, source identity, parser name/version, input bytes, units produced, failure category, review requirement, and publication revision. Avoid logging entire documents, secrets, or personally identifying data unnecessarily. Use sampling and retention policies appropriate for your environment.

Define what *ready* means. For example: all critical runbooks were processed, citations have adequate locators, rejected files are visible to operators, and the published index has no unauthorized sources. A successful HTTP response from an upload endpoint is **not** proof that the knowledge base is ready for accurate answering.

---

## 8. Knowledge check

These questions connect the concepts to actual engineering choices. Answer using your own reasoning and the laboratory's results.

**Question 1 — Boundaries.** A new PDF is loaded, but the answer for a known question is still wrong. What evidence would help you determine whether the problem occurred during parsing, retrieval, or generation? Explain the difference between these stages.

**Question 2 — Identity.** The runbook's text changes while its `source_id` remains constant. Which fields should change in the output record? Which should remain stable? When might a metadata-only update still require downstream reprocessing?

**Question 3 — Citation integrity.** Your HTML extractor produces only document-level text. A teammate wants to attach `line=42` to every retrieved passage. Why is that unsafe? Propose one honest alternative.

**Question 4 — Safety.** Why is `"visibility": "public"` in a manifest not sufficient evidence that a user can read a document? Explain which trusted system would need to make that decision in production.

**Question 5 — Evaluation.** A PDF parser processes 100 files with no exceptions. What important quality issues might still remain? Identify at least four checks you would add.

### Applied exercise — Corpus Readiness Report

Use the companion lab to produce a short evidence package:

1. Execute the default fixtures and save the catalog JSON plus passing test output.
2. Modify the runbook's escalation instruction; report the before/after record ID and both hashes.
3. Add a malformed JSON file **through the manifest**. Show that ingestion fails and the previously published catalog remains unchanged.
4. Add a second source containing identical normalized text. Record the duplicate warning and explain why automatic merging might be inappropriate.
5. Write a 200–350 word engineering note recommending an ingestion strategy for **a corpus of 5,000 technical PDFs, some scanned**, including the extraction evaluation you would perform before selecting a parser.

**20-point completion rubric:** source and record lineage (5), reproducible change experiment (4), failure/rollback evidence (4), duplicate handling explanation (3), architecture and evaluation reasoning (4). A strong submission must not claim the lab performs OCR, semantic retrieval, or generation.

## 9. Summary and next steps

Document ingestion is **not** equivalent to sending extracted text to an embedding API. It is the controlled conversion of approved sources into reviewable, addressable records. Good ingestion preserves identity and location, distinguishes raw source changes from normalized-content changes, makes defects visible, and avoids promoting untrusted content or metadata into authority.

In the next chapter, **`rag.m01.c04` — Chunking Strategies and Context Boundaries**, we will take these ingestion records and explore how to divide them into useful retrieval passages without losing important context or provenance.

## 10. Sources and further reading

**User-provided course source (topic basis, not reproduced):** `Production-RAG.txt`, especially its document-loader and PDF-loader material near 15:35–29:25. The source discusses document objects, extracted text and metadata, and loader variations. The treatment of identity, review gates, safe publication and authorization in this chapter is an **original engineering extension**, not something the transcript was assumed to prove.

**Primary technical references (verified November 24, 2026):**

1. [PyMuPDF — Recipes: Text](https://pymupdf.readthedocs.io/en/latest/recipes-text.html): extraction options, block views and reading-order caveats.
2. [PyMuPDF — Appendix 1: Text Extraction](https://pymupdf.readthedocs.io/en/latest/app1.html): detailed extraction behavior and ordering.
3. [PyMuPDF — OCR documentation](https://pymupdf.readthedocs.io/en/latest/ocr/index.html): OCR as a separate processing capability.
4. [Apache Tika Documentation](https://tika.apache.org/docs/): format detection, parsing, metadata and scalable extraction mechanisms.
5. [Amazon Bedrock — Direct document ingestion](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-direct-ingestion-add.html): ingestion/deletion and source metadata in managed knowledge bases.
6. [OWASP — LLM01:2026 Prompt Injection](https://genai.owasp.org/llm2026/llm012026-prompt-injection/): untrusted retrieved documents and prompt-injection boundaries.

**Source boundary:** None of the external resources certifies the companion lab as production secure. This laboratory is an educational implementation, and its specific behavior is validated by its own tests.
