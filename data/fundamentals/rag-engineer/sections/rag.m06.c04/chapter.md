---
id: rag.m06.c04
guide: production-rag
module: rag.m06
chapter: 4
title: Multimodal RAG for Tables, Figures and Images
outcome_id: RAG-O6
level: advanced
kind: architecture
priority: extension
status: mapped
language: en
content_version: 1.0.0
last_technical_check: 2026-11-27
estimated_read_minutes: 55
estimated_lab_minutes: 90
prerequisites:
- rag.m01.c03
recommended_background:
- rag.m01.c04
- rag.m03.c02
- rag.m03.c04
- rag.m05.c04
learning_objectives:
- Identify evidence lost when tables, charts, and figures become unstructured text.
- Compare structure-aware, visual, and hybrid retrieval without conflating architectures.
- Preserve document/page/element-level provenance and authorization during answers.
- Validate structured evidence and abstentions, then design evaluation for correctness, cost, and accessibility.
source_topics:
- RAG-24
source_coverage: supported
source_anchors:
- Production-RAG.txt [7:24:03–7:34:28]
verification_status: transcript-inspected-and-primary-references-reviewed
lab_path: ../labs/rag.m06.c04/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m06.c04.zip
source_original_sha256: fa9fc967f1354fd3a8792b6ec35fcc19bdc597c419defaebc2e2b91e607a96b1
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m06.c04.md
---

# Multimodal RAG for Tables, Figures and Images

> **Engineering question:** Your document retriever locates the correct PDF page. That page includes a table with two similar rows, a chart with an unlabeled axis, and a system diagram. Can your application return the *right relationship* between values, defend the answer with a precise citation, and recognize what it cannot actually read?

A passage of plain text is a useful unit of retrieval. Yet many technical documents do not store their meaning as independent sentences. A table uses **row–column intersections**. A chart uses **series, axes, units, legends, and visual marks**. A process diagram uses **nodes, labels, arrows, and spatial relationships**. An image may communicate information that has no useful text alternative at all.

A Retrieval-Augmented Generation (RAG) system that treats every document as a bag of extracted characters may recover the right page while losing the relation that makes the answer possible. Conversely, it is a mistake to assume that every PDF requires a vision-language model (VLM). A well-structured CSV, HTML table, or accessible chart can often be indexed and answered with reliable text-based processing.

This chapter is an **advanced architectural option**, not a mandatory replacement for the text-first baseline. It connects document ingestion, retrieval evaluation, citation quality, access control, and operational cost. The goal is to determine **which evidence representation is sufficient for a particular task**.

## 1. Learning outcomes and deliverables

By the end, you should be able to:

1. Identify evidence lost when tables, charts, and figures become unstructured text.
2. Compare structure-aware, visual, and hybrid retrieval without conflating architectures.
3. Preserve document/page/element-level provenance and authorization during answers.
4. Validate structured evidence and abstentions, then design evaluation for correctness, cost, and accessibility.

**Student artifacts:** a reproducible experiment report, the 97-test suite, one annotated cell-level citation, one chart-point citation, one justified abstention on a visual-only figure, and an architecture decision record (ADR).

**Prerequisites:** `rag.m01.c03` for extraction and provenance, plus a working understanding of top-k search and document-level authorization. Review `rag.m03.c04` if you need a refresher on claim support and abstention.

**Implementation honesty:** the required lab uses manually verified synthetic tables, numeric chart data, and human-authored figure descriptions. It executes retrieval, exact-value lookup, calculations, access checks, and citations. It does **not** execute OCR, page-image embeddings, ColPali, a vision-language model, or an LLM. These are separate engineering extensions.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | The problem is lost structure, not just missing text → Model the source as verifiable elements | ~15 min |
| 2 | The offline lab: structure, provenance, and abstention → Architectural trade-offs and cost | ~15 min |
| 3 | Failure modes and operational checks → Chapter close: what changed in your RAG design? | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. The problem is lost structure, not just missing text

> **Reading session 1/3 · ~15 min** — The problem is lost structure, not just missing text. Focus on the examples and confirm the stated limitation before continuing.

Consider a report with a table of revenue in **USD thousands**:

| Region | Q1 2026 | Q2 2026 |
|---|---:|---:|
| East | 120 | 155 |
| West | 95 | 91 |
| South | 110 | 80 |

The original table encodes multiple relationships:

- The value **155** belongs to **East**, **Q2 2026**, and the **revenue** measure.
- The unit is **USD thousands**, not dollars, percentages, or counts.
- The row and column headers are part of the evidence, not decorative metadata.
- A comparison such as “How did East change from Q1 to Q2?” requires *two specific cells* and an explicitly defined subtraction order.

A simplistic extractor might produce:

```text
Region Q1 Q2 East 120 155 West 95 91 South 110 80
```

This text still contains every number, but it no longer carries a reliable machine-readable association between a particular row and column. A model might reconstruct the table correctly; it might also swap columns or use a neighboring value. Finding the correct page is necessary, not sufficient.

The same issue appears in a chart. Extracting the labels `May`, `June`, `230`, `210` does not prove which point belongs to which period, whether the unit is milliseconds, or whether the y-axis is truncated. For an architecture diagram, detecting the labels `gateway`, `retrieval`, and `index` does not establish the direction of an arrow.

**Important qualification:** text extraction does not *always* destroy tables. A digital PDF can contain tagged structure, and specialized parsers can reconstruct tables and reading order. The risk depends on document quality, parser capability, layout complexity, and downstream representation. A vision model also can make errors; rasterizing a page does not guarantee a correct interpretation.

### 2.1 Four distinct evidence types

| Evidence form | Example question | What must be preserved |
|---|---|---|
| Plain text | “What does the policy say about retention?” | Span, section, document version |
| Table | “What was West revenue in Q2?” | Row, column, header hierarchy, unit, cell |
| Chart | “What was p95 in June?” | Series, period, axis, unit, data provenance |
| Figure / diagram | “Where do authorized requests go?” | Labels, relation direction, image region or verified description |

A question can require more than one form. A report might contain a caption explaining an outlier and a figure showing the precise series. A hybrid design should link the caption, chart, and source page rather than treating them as unrelated passages.

## 3. Three production architecture choices

### 3.1 Structure-aware textual indexing

When source data can be reliably extracted as tables or semantic document elements, preserve that structure and derive search text from it.

```text
PDF / HTML / CSV / digital report
           |
  Parser + table/chart validation
           |
  Structured element records
    - table / row / column / unit
    - chart / series / point / unit
    - figure / approved description
           |
  Lexical or semantic element index
           |
  Retrieve element -> evaluate exact evidence
           |
  Answer with cell-/point-level citation
```

A serialized table cell might look like:

```json
{
  "document_id": "acme-sales-2026",
  "page": 2,
  "revision": 4,
  "element_id": "tbl-revenue",
  "row_id": "east",
  "column": "Q2 2026",
  "value": 155,
  "unit": "USD thousands",
  "verification": "approved_source_export"
}
```

You may create an indexable sentence—“East Q2 2026 revenue: 155 USD thousands”—for retrieval, while retaining the **original structured cell** as the authoritative evidence. The sentence is an index artifact; the cell and its source pointer are the citation target.

**Strengths:** inspectable, economical when the source structure is reliable, easy to validate numerically, and accessible to text-only users. **Limitations:** difficult with scanned forms, charts without source data, handwritten annotations, nested merged tables, rotated labels, and complex diagrams.

The PyMuPDF `Page.find_tables()` API is one example of table detection for PDFs; page rendering via `Page.get_pixmap()` supports a different, visual workflow. Their availability does not guarantee extraction accuracy for every PDF [4]. Docling provides other document-conversion and structure-reconstruction pathways [5]. Treat extracted values as candidates until they pass validation appropriate to the data's risk.

### 3.2 Page-image retrieval with a vision model

Some information exists primarily in the visual layout. A page-image approach retains the page as an image and learns representations that can compare a text query with that page:

```text
Source PDF -> Render pages as images
                          |
                  Vision-document encoder
                          |
                 Multi-vector page index
                          |
Text query -> Compatible query encoder
                          |
                  Visual retrieval / ranking
                          |
                 Authorized page images
                          |
                  Vision-language model
                          |
             Answer + grounded page evidence
```

**ColPali** is a documented family of visual document retrieval techniques. In the original research, document pages are encoded using a vision-language model into **multiple token/patch representations**, not merely one embedding for the entire page; retrieval uses a **late-interaction** mechanism to match query representations against page representations [1][2].

One simplified form of late-interaction scoring is:

\[
S(q,d)=\sum_{i\in q}\max_{j\in d}\operatorname{sim}(q_i,d_j)
\]

Here, a query vector \(q_i\) scores against the best matching document-patch vector \(d_j\). This is a teaching-level abstraction: actual model preprocessing, normalization, batching, and scoring details depend on the chosen implementation.

This is **not the same operation as late chunking** from the preceding chapter. Late chunking calculates chunk representations after longer-context token encoding; ColPali-style late interaction scores a query against a *set of document/page representations*. The word *late* describes different locations in different pipelines.

**Strengths:** can preserve visual layout as input and avoid requiring a perfect textual reconstruction before retrieval. **Limitations:** greater storage and compute needs for many vectors per page, page-image resolution constraints, uncertain interpretation of small text or figures, and potentially coarse citations if only a page is returned. It does **not** eliminate OCR-like reading errors or hallucination in the final VLM answer.

A VLM response is still a claim requiring evidence. An image retrieved as relevant is not proof that the particular numeral or arrow relation was interpreted correctly.

### 3.3 Hybrid routing by evidence type

A practical architecture can combine paths:

```text
                   User question
                         |
                Scope + query analysis
                         |
           +-------------+--------------+
           |             |              |
     Structured table    Text      Visual-heavy page
           |             |              |
      Table/cell      Text index     Page-image index
         retrieval      retrieval       / vision
           |             |              |
           +-------------+--------------+
                         |
             Evidence-grade + cite
                         |
             Supported answer / abstain
```

The routing decision may be deterministic (document type and query classification), model-assisted, or human-approved. Routing must not change authorization. Page images, extracted text, embedded patches, captions, and cached descriptions all derive from a source that may have a tenant, classification, and retention requirements.

Start with a single reliable path. Introduce a second path only if evaluation shows that the added complexity covers real failure cases.

---

## 4. Model the source as verifiable elements

Multimodal retrieval requires more than an `embedding` column. It needs a **source model** that connects retrieved representations to underlying evidence.

For a page, store:

- `document_id`, `page_id`, `page_number`, and `revision`;
- tenant or access scope, current authorization state, and source lifecycle state;
- a content hash or equivalent version signal;
- element identity, type, position/bounding box when available, and section hierarchy;
- extraction method (`native_table`, `verified_export`, `OCR`, `human_description`, `vision_inference`), along with verification status;
- original source location and permissible retention policy.

For a table, also preserve **column headers, row labels, merged-header meaning, and units**. For a chart, preserve **series identifiers, axis labels, points, units, and source of numeric data**. For a figure, store its **asset reference, caption, and the origin of its description**. A machine-generated alt text that has not been reviewed is not equivalent to a human-verified account of what the figure shows.

### 4.1 Evidence citations are typed

Document citations are often too vague for numeric or diagram-heavy questions. A more precise citation contract can name:

```text
Document acme-sales-2026
Page 2, revision 4
Element tbl-revenue
Row east, column Q2 2026
```

For a chart, cite `chart-latency`, series `api-p95`, period `June 2026`, and the source's numeric unit. For a diagram, cite the element and the verified description or image region used. If the application has only a page reference, explain the coarser granularity and avoid implying that a specific cell was automatically checked.

A citation must be tied to the source version actually used. If a financial report is replaced, stale extracted values and their embeddings need lifecycle management. If permissions are revoked, previously cached page images or figure descriptions must no longer be supplied simply because retrieval found them earlier.

### 4.2 A sample lifecycle policy

1. Ingest source with document identity and source revision.
2. Extract elements and attach page/region provenance.
3. Validate table schemas and numeric units; flag ambiguous cells.
4. Store original assets and derived content under the source's access policy.
5. Index allowed representations, including their model or parser version.
6. Retrieve candidates *within the authorized scope*.
7. Recheck current authorization and source revision before answer assembly.
8. Return only verified evidence or explicitly abstain.
9. On source changes, invalidate or rebuild affected element/index versions.

This is a recommended engineering workflow, **not** an assurance that a local exercise implements enterprise identity, distributed transactions, or regulatory deletion requirements.


> **Pause & retrieve:** Why is finding the correct PDF page insufficient to cite a cell value?

## 5. The offline lab: structure, provenance, and abstention

> **Reading session 2/3 · ~15 min** — The offline lab: structure, provenance, and abstention. Focus on the examples and confirm the stated limitation before continuing.

The included lab uses **Python standard library only**. It contains eight manually curated, fictional pages across ACME and Globex. It also includes two small SVG assets used to demonstrate that image presence alone is not image understanding.

The required files are:

```text
career-forge-rag-m06-c04-lab/
  README.md
  multimodal_lab.py
  run_experiment.py
  data/
    corpus.json
    queries.json
  assets/
    service-architecture.svg
    indicator-badge.svg
  results/
    comparison.json
  tests/
    test_multimodal_lab.py
```

The corpus includes:

- A structured revenue table (three regions; Q1 and Q2).
- An incident-count table (two services; January and February).
- A chart with verified p95 latency points and units.
- A diagram with a human-verified text description.
- A visual-only badge with no validated description.
- A similarly worded but **separate-tenant** revenue table.
- A retired revenue snapshot with deliberately obsolete values.
- A machine-extracted chart whose values are not verified.

### 5.1 What the code really executes

`PageIndex.retrieve()` runs **BM25-style lexical scoring** on one of two representations:

- `structured=False`: page title plus a simplified flat-text extraction;
- `structured=True`: indexable text derived from approved table cells, chart points, and verified descriptions.

This comparison highlights how representation changes the words available to the retriever. It does not compare image embeddings against text embeddings.

`PageIndex.resolve()` then uses a **pre-specified structured query plan** from the fixture. For a table question, the plan identifies the required row and column, and the resolver reads the authoritative cell. For a chart, it identifies the verified series and period. For a diagram, it may use a human-verified description. The program is not interpreting arbitrary natural-language questions into plans; that step remains an extension.

```python
from pathlib import Path
from multimodal_lab import Scope, load_fixtures

index, queries = load_fixtures(Path('.'))
q = next(q for q in queries if q['id'] == 'q01')
scope = Scope('acme', frozenset({'reader'}))
result = index.resolve(q, scope)

assert result['answer'] == '155 USD thousands'
assert result['citations'][0]['row_id'] == 'east'
assert result['citations'][0]['column'] == 'Q2 2026'
```

The lookup is evidence-based because the stored row and column are real fixture fields. It is **not** proof that a VLM read the image, that a model generated the correct answer, or that an automated parser recovered those fields from an arbitrary PDF.

### 5.2 A two-cell comparison needs two citations

The question “How did East revenue change from Q1 to Q2?” requires:

\[
\Delta=155-120=35\;\text{USD thousands}
\]

The lab reports a citation for **both** cells, not just the newer value. A single citation to Q2 would be insufficient to reproduce the difference. In production, your response format can additionally include arithmetic provenance (operator, operand references, unit compatibility, and rounding convention).

### 5.3 Charts require verified data—not speculative pixel reading

For the latency chart, the structured source provides:

```text
Series: api-p95
Metric: p95 latency
May 2026: 230 ms
June 2026: 210 ms
Origin: verified_export
```

The lab answers “What was June p95 latency?” using the verified numeric point and cites the exact series/period. It does not infer 210 by looking at an SVG line or a screenshot. If your only available artifact is a chart image, you must choose a validated extraction, visual-model path, or an explicit refusal to report an unverified number.

### 5.4 Figures and accessibility

The service architecture asset includes a source description verified in the fixture: “The gateway forwards authorized requests to the retrieval service, which reads the document index.” The lab can answer a question at that level and cite the verified description.

The inspection-badge asset intentionally contains visual information but has **no validated description** in its evidence record. The lab must **abstain** when asked for the badge's color. An engineer could inspect the SVG manually, or implement a separate reviewed visual interpretation workflow, but the current text-only resolver has no license to infer that color from the asset's pixels.

This is not a weakness to hide. A system that knows **which modality it has actually processed** is safer than a system that claims to have seen images it never examined.

### 5.5 Access and source-version tests

The fixture contains a Globex sales page with similar words to an ACME query. The search must not reveal it to an ACME user. A retired ACME page contains a high but incorrect value; it must not enter the candidate list. Changing a user's role must prevent a previously available source from being assembled into a new answer.

These are local policy fixtures, not a substitute for trusted authentication middleware, RLS in a database, scoped object-storage URLs, or verification of permissions at image/embedding caches.

## 6. The experiment and what it proves

The frozen dataset contains **13 questions**: five development and eight test questions. The eight answerable questions cover table cells, a two-cell subtraction, chart points, and a verified figure description. Five questions intentionally require abstention because evidence is missing, unavailable to the tenant, or unverified.

The executed report is:

| Split | Queries | Answerable | Flat-text source Hit@3 | Structured source Hit@3 | Structured answers correct | Correct abstentions |
|---|---:|---:|---:|---:|---:|---:|
| Development | 5 | 5 | 5/5 | 5/5 | 5/5 | 0 |
| Test | 8 | 3 | 3/3 | 3/3 | 3/3 | 5/5 |

**Interpretation:** both representations locate the relevant page among the top three for all answerable examples. The value of preserving structure here is **not** a larger Hit@3. It is the ability to extract a *specific, validated row–column or series–period value* and attach a precise citation. The flat-text implementation is not supplied with an answer-generation component, so the table does **not** claim “structured RAG beats text RAG by X%.”

Likewise, the five abstentions verify contracts for deliberately prepared negative cases. They do not prove that a model will abstain reliably on real-world images. All labels, descriptions, and query plans are synthetic and authored for this lab.

### 6.1 Why a source hit can be misleading

Suppose both retrieval paths return the revenue page at rank 1. A document-level Hit@1 metric gives both full credit. Yet the question may require an exact numeric value in a specific row and time period. If the extracted text has no reliable cell structure, **source retrieval success** and **answer evidence completeness** diverge.

For a real benchmark, measure at least three separate layers:

1. **Retrieval:** correct pages/elements in top-k, Recall@k and source Hit@k.
2. **Evidence extraction:** correct row/column pair, figure region, chart series/point, unit, source revision, and completeness of citations.
3. **Answer generation:** factual support, numeric correctness, abstention calibration, and ability to reproduce the answer from cited evidence.

Some benchmarks need a fourth layer: **accessibility**, such as the availability and accuracy of text alternatives for important diagrams, tables that remain navigable, and whether a screen-reader user can access equivalent evidence.

### 6.2 Design a less biased evaluation

The corpus was built around specific failure modes, and the query plans already identify target evidence types. A fair comparison of two full pipelines should instead use:

- Independently collected and annotated queries that reflect user demand.
- Documents with mixed native tables, scans, charts, captions, and figures.
- A consistent authorization policy, retrieval budget, answer budget, and measurement window.
- Human-reviewed target cells, series/points, figure regions, and citations.
- Separate development and held-out test collections with versioned documents.
- Reported errors, not just successful examples; confidence intervals where data supports them.
- Measured latency, memory, index storage and token costs for each approach.

You should also distinguish **parser error** from **retrieval error**, **visual interpretation error**, and **generated-answer error**. An incorrect numeric value in an extracted table cannot be repaired reliably merely by raising top-k.

---

## 7. Architectural trade-offs and cost

| Approach | Best starting point | Main limitation | Operational footprint |
|---|---|---|---|
| Plain-text RAG | Text documents, simple HTML, high-quality tagged text | Layout relations may disappear | Usually lowest complexity |
| Structure-aware extraction | Tables, CSV, digital reports, chart data exports | Extraction validation can be difficult | Parser + structured store + text index |
| Caption-assisted image retrieval | Figures with high-quality reviewed descriptions | Description may omit queried visual details | Caption/asset lifecycle + review |
| Page-image VLM retrieval | Scans, diagrams, dense visual layouts | Visual interpretation and page-level citations can be wrong | Rendering, image storage, vision compute |
| ColPali-style multi-vector retrieval | Visually rich pages and layout-dependent retrieval | Multi-vector storage, compute, indexing, and evaluation complexity | Vision encoder + multi-vector scorer/index |
| Hybrid | Mixed corpus with measured complementary failures | Routing, duplication, cost and access policy | Multiple index paths and quality gates |

The source transcript suggests rough price multipliers and states that multimodal processing may cost around ten times as much as text RAG. That is **not a general engineering constant**. Real costs depend on page count, image resolution, model size, GPU utilization, compression, multi-vector count, concurrency, caching, and provider pricing. Measure your actual workload.

Some costs are one-time or periodic (PDF rendering, table extraction, indexing); others recur with each request (embedding a query, scoring candidates, VLM generation). A fair architecture decision accounts for both.

A simple monthly model is:

\[
C_{\mathrm{month}} = C_{\mathrm{ingest}} + C_{\mathrm{storage}} + N_q(C_{\mathrm{retrieval}} + C_{\mathrm{answer}}) + C_{\mathrm{operations}}
\]

Your report should label whether each number was **measured**, **estimated from published pricing**, or **assumed for a scenario**. Never turn absent provider-usage data into a zero-dollar cost.

### 7.1 Latency and context budgets

Vision-based pathways may process more data than a short text snippet. Enforce page count, image resolution, rendering time, memory, context size, and model-call limits. For multi-page queries, decide whether each page is processed independently or a longer document state is maintained. If you cannot reliably ground a figure answer at the required resolution, returning a confident guess is not a sensible fallback.

### 7.2 Privacy and authorization

An image is still user data. A cached screenshot can reveal restricted financial figures even when the text retriever enforces tenant filters. Embeddings, thumbnails, captions, charts, OCR transcripts, and VLM responses all inherit access requirements from their sources. Authorize candidate retrieval and reauthorize at context assembly; log IDs and metrics rather than raw sensitive page contents by default.

### 7.3 Document updates

When a document revision changes, ask which derived assets are invalid:

- Page raster images: usually invalidated if the page rendering changes.
- Table exports and caption descriptions: invalidated if relevant regions or values change.
- Text embeddings: invalidated if indexed text changes.
- Visual multi-vector representations: invalidated when their source page or encoder changes.
- Citations and cached answers: invalidated or explicitly tied to old revisions.

If a diagram can be updated independently of its surrounding text, a single document-level `updated_at` timestamp might not be granular enough. Keep source hashes and element/revision mappings where justified.


> **Pause & retrieve:** When should a visual question trigger abstention rather than a guessed answer?

## 8. Failure modes and operational checks

> **Reading session 3/3 · ~15 min** — Failure modes and operational checks. Focus on the examples and confirm the stated limitation before continuing.

| Failure mode | Symptom | Detection | Corrective action |
|---|---|---|---|
| Table row drift | Correct number, wrong region | Cell-level gold judgments | Reconstruct or manually verify table |
| Merged-header loss | Quarter/year swapped | Header-hierarchy checks | Preserve hierarchical column keys |
| Unit loss | `155` reported as dollars | Unit contract tests | Store unit with value and citation |
| Chart legend confusion | Wrong colored series | Series/axis gold cases | Use verified data export or visual review |
| Image-only document | No searchable text | Extraction coverage check | Route to visual path or abstain |
| VLM visual misread | Wrong small label/arrow | Human visual QA | Improve resolution, region selection, or reject |
| Unreviewed alt text | Confident unsupported caption | Description-origin metadata | Gate on verified description |
| Page/version mismatch | Correct source, outdated number | Version and hash check | Reindex and invalidate caches |
| Cross-tenant leakage | Restricted image in answer | Auth negative tests | Scope retrieval and rendering/citation URLs |
| Missing visual accessibility | Figure cannot be understood in text | Accessibility audit | Add reviewed equivalent description |

Do not rely on a model's self-reported confidence to establish these checks. Prefer observable properties, reviewed evidence, or explicit human assessment. A high similarity score means that a page may match the query—it does not guarantee the table cell or figure interpretation is accurate.

## 9. Production implementation blueprint

A deployment design might separate:

**Ingestion workers:** receive documents, validate file types, render pages when needed, run parsers/vision processing, emit element records, and store provenance. Workers must handle malformed files, resource caps, and duplicate job identities.

**Document/element store:** holds versioned source pages, structured tables, chart data, figure assets, access policies, and quality flags. The schema should support reconstruction from source rather than making the vector index the sole system of record.

**Retrieval indexes:** one or more text indexes, structured-field indexes, and optionally a page-image/multi-vector index. Each index record points back to the authorized source identity.

**Query service:** receives trusted scope from authentication, selects retrieval routes, caps work, assembles authorized candidate evidence, and records compact tracing metadata.

**Evidence and answer service:** validates evidence type, completeness, citation identity, and whether the chosen generation path can actually read the given modality. It can abstain rather than produce a high-confidence visual guess.

**Monitoring and release gates:** track source coverage by modality, parser failures, OCR and VLM errors where applicable, retrieval/evidence metrics, queue age, costs, page processing times, and regressions on a pinned benchmark.

A release should be rejected if an update opens cross-tenant access, silently replaces verified cell values with unreviewed guesses, breaks revision mappings, or lacks a usable fallback when a vision service is unavailable.

### 9.1 Example request/evidence contracts

```json
{
  "question": "What was East revenue in Q2 2026?",
  "evidence": {
    "document_id": "acme-sales-2026",
    "page": 2,
    "revision": 4,
    "element_id": "tbl-revenue",
    "row_id": "east",
    "column": "Q2 2026",
    "value": 155,
    "unit": "USD thousands"
  }
}
```

For a real public API, **do not trust a client-supplied tenant or document permission** merely because it appears in the JSON. The server must derive scope from authenticated context. This lab does not implement an identity provider, so its `Scope` objects are explicitly trusted *fixtures*, not a deployable security boundary.

## 10. Exercises and assessment

### Exercise A — Reproduce and annotate

From the laboratory directory:

```bash
python run_experiment.py
PYTHONPATH=. python -m unittest discover -s tests -v
```

Explain the two reported Hit@3 values, and identify at least one important question they **cannot** answer. Include an example of a table cell citation and explain each field's purpose.

### Exercise B — Design an honest comparison

Extend the corpus with one more verified table and two additional query cases. Keep the original development and test sets unchanged. Compare retrieval Hit@k, evidence accuracy, and abstention, and state which changes are improvements and which are merely differences in representation. Do not put a target cell directly into a query's retrieval string just to guarantee that it wins.

### Exercise C — A figure that cannot be read

Find the inspection-badge query. Explain why the offline system abstains even though an SVG asset exists. Propose a legitimate visual interpretation workflow, including how a human would review or audit the extracted description and where the citation should point. Your design should avoid claiming that the current code sees image pixels.

### Exercise D — Fail a safety contract

Construct a test where an ACME user asks for an answer found only in a Globex page. Make sure no source or numeric value leaks. Then simulate changing an authorized page's revision after retrieval but before context construction; describe how you would prevent a stale citation in a distributed implementation.

### Exercise E — Architectural decision record

Write a one-page ADR for a customer-support knowledge assistant whose corpus contains 75% clean text/CSV, 15% digital PDFs with tables, and 10% scanned manuals and diagrams. Your ADR must include:

1. The least complex viable baseline.
2. Which document classes would justify structure-aware parsing, a visual path, or human review.
3. A measurable quality gate for table/figure questions.
4. Page/image authorization and retention requirements.
5. Ingestion-time versus query-time cost and latency budgets.
6. Reasons **not** to implement ColPali-style retrieval yet.

### Knowledge check

1. How can Hit@1 improve without numeric answer correctness improving?
2. Why does a figure's verified caption not necessarily answer every possible visual question?
3. What makes a chart-point citation stronger than a page-only citation?
4. In what sense is ColPali multi-vector retrieval different from both single-vector embeddings and late chunking?
5. When is a structured text route preferable to vision retrieval?
6. Why must a cached page image be covered by the same authorization policy as its underlying document?
7. What evidence would justify paying more for a multimodal pipeline?
8. Which numerical costs in the original transcript must be treated as illustrative rather than guaranteed?

**Exit gate:** submit the experiment report, the full test output, an ADR, one answer with typed citations, one justified abstention, and a discussion of whether a vision path is warranted by real evaluation data. The exercise is complete when the student can explain both the capabilities and the *non-capabilities* of the implemented code.

---

## 11. Source alignment, primary references, and claims requiring care

### Original transcript alignment

The original `Production-RAG.txt` sequence at **7:24:03–7:34:28** introduces mixed-format PDFs, tables, charts, visual document retrieval, ColPali, VLM-backed answering, typical use cases, and operational cost concerns. It also explicitly states that its presentation is a **simulation** at approximately **7:26:22–7:26:39**. The curriculum uses that emphasis on the consequences of losing layout, but adds independent evidence-type contracts, provenance, authorization, reproducible tests, accessibility, and abstention rules.

Three claims from the talk require qualification:

- ColPali is not correctly characterized as a single-vector representation of an entire page. The original method uses multi-vector representations with late-interaction scoring [1][2].
- Page-image processing does not guarantee “no text extraction errors,” perfect layout interpretation, or numerically accurate answers. It simply changes the representation and failure modes.
- “Ten times more expensive” is a presentation example, not a general rule. Benchmark real models, infrastructure, usage, and document types.

### Primary references (accessed/reviewed 2026-11-27)

1. **Faysse et al. — *ColPali: Efficient Document Retrieval with Vision Language Models***. Peer-reviewed ICLR 2025 paper, with the method and experimental setup. <https://proceedings.iclr.cc/paper_files/paper/2025/hash/99e9e141aafc314f76b0ca3dd66898b3-Abstract-Conference.html>
2. **Hugging Face Transformers — ColPali model documentation and visual document retrieval**. Multi-vector page representation, model interfaces, and visual retrieval overview. <https://huggingface.co/docs/transformers/model_doc/colpali> and <https://huggingface.co/docs/transformers/tasks/visual_document_retrieval>
3. **Hugging Face — ColPali explanation**. Late-interaction mechanism, page-image indexing trade-offs. <https://huggingface.co/blog/manu/colpali>
4. **PyMuPDF official Page API**. Page rendering (`get_pixmap`), table discovery (`find_tables`), and source/page operations. <https://pymupdf.readthedocs.io/en/latest/page.html>
5. **Docling project**. Document conversion and structure-aware processing of tables, figures, and page layout. <https://docling.ai/> and <https://docling-project.github.io/docling/reference/pipeline_options/>

**Scope of verification:** the sources support the conceptual methods and publicly documented interfaces. This package does not claim to have executed ColPali, a VLM, Docling, PyMuPDF or cloud inference. Library versions and provider costs must be pinned and validated during a future optional integration experiment.

---

## 12. Chapter close: what changed in your RAG design?

You began this volume with plain text documents, reliable ingestion, chunking, indexes, retrieval, metrics, security, and production readiness. You now know why “retrieve a page” is sometimes an inadequate success criterion. The true output of retrieval is **usable evidence**: a table cell with its column and unit, a chart point with its series and period, or a figure relation that your system genuinely verified and can cite.

The engineering decision is neither “always use vision” nor “text is enough.” It is to choose the simplest representation that preserves the facts users need, evaluate the resulting answers, and account for the additional cost and trust boundaries. A system that can say *“I found the image, but I have not verified what it depicts”* may be doing better engineering than one that gives a fluent but ungrounded answer.

**Next:** the Production RAG curriculum is now fully authored in its 30 planned chapters. Before external publication, perform a consolidated editorial audit, validate optional neural/visual integrations on representative data, and run student usability reviews. The next curriculum in the Career Forge library is **LLM Evaluation & Observability**.
