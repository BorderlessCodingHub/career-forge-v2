---
id: rag.m02.c04
guide: production-rag
module: rag.m02
title: Lexical Retrieval and BM25
subtitle: Recover exact technical evidence with an explainable term-based ranking baseline
level: intermediate
kind: implementation
priority: core
estimated_read_minutes: 35
estimated_lab_minutes: 55
prerequisites:
- rag.m01.c03
recommended_background:
- rag.m02.c02
- rag.m02.c03
learning_objectives:
- Explain BM25 using term frequency, document rarity, length normalization, and tokenization.
- Implement a reproducible inverted index and inspect deterministic scores and rankings.
- Evaluate exact identifiers, paraphrases, and missing-evidence queries with relevance judgments.
- Choose a lexical baseline and state when semantic or hybrid retrieval needs evaluation.
source_topics:
- RAG-08
source_coverage: supported
verification_status: transcript-checked-primary-docs-reviewed-stdlib-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m02.c04/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m02.c04.zip
source_original_sha256: d97f6bfa147ba408566e898cd8fa52c25defd0ed019d05a1dc5d3cd76e084dc0
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m02.c04.md
---

# Lexical Retrieval and BM25

> **Engineering question:** When a technical query contains an exact identifier or an unfamiliar acronym, how do you reliably retrieve the right source—and how do you prove your lexical retriever is working?

The Orion documentation assistant already ingests documents, preserves their origins, indexes representation vectors, and interprets similarity rankings. It can also restrict retrieval to an authorized scope. But the next production-like incident exposes a different weakness.

An engineer enters **`SQ-7742X specifications`**. The corpus contains several network-device specification documents. A vector retriever can find documents *about specifications* without reliably distinguishing the two nearby product identifiers `SQ-7742X` and `SQ-7742Y`. Whether it fails depends on the embedding model, corpus and query—not on a universal rule that embeddings cannot represent codes.

A second engineer searches for **`ECONNREFUSED database`**. They do not need the most broadly related database document: they need the runbook for that exact error. An acronym such as **`WCAG2.1`**, an invoice number such as **`INV-7742`**, or a quoted configuration key can impose the same requirement. In these cases, exact token evidence matters.

This is why a well-designed RAG system should understand **lexical retrieval** before jumping to more sophisticated hybrids. A lexical system indexes terms occurring in documents and ranks those documents using measurable properties of the term distribution. **BM25** is a widely used term-based ranking function that builds on three signals: *how often a matching term appears in a document*, *how many documents contain the term*, and *the document's length relative to the corpus*.

But BM25 does not magically understand meaning, and it cannot compensate for a broken tokenizer. A query for **`authenticate`** will not automatically match a document that says only **“sign in”**. Likewise, `SQ-7742X` and `SQ7742X` can be different lexical terms, depending on analysis settings. The correct design is not “always choose keywords.” It is **design a reproducible baseline, measure the kinds of queries it handles, and only add complexity when the data supports it**.

**Laboratory truth in one sentence:** the required Python lab implements a real single-field BM25 calculation over a small, synthetic corpus. It does *not* use neural embeddings, a production search service, a large-scale inverted index, or a generative LLM. An optional neural comparison is included separately and was not executed during core validation.

---

## 1. Learning outcomes and prior knowledge

After finishing this chapter you should be able to:

1. Explain BM25 using term frequency, document rarity, length normalization, and tokenization.
2. Implement a reproducible inverted index and inspect deterministic scores and rankings.
3. Evaluate exact identifiers, paraphrases, and missing-evidence queries with relevance judgments.
4. Choose a lexical baseline and state when semantic or hybrid retrieval needs evaluation.

**Required prerequisite:** `rag.m01.c03 — Document Ingestion, Parsing and Provenance`. You need a stable document identity, source identity and normalized source text. The previous chapters on cosine similarity and retrieval scopes are useful, but lexical retrieval can be studied independently.

**Deliverable:** run `career-forge-rag-m02-c04-lab`, submit the deterministic report and green tests, explain two rankings using their score components, and write a brief engineering decision about retrieval strategy.


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Lexical retrieval is not “just Ctrl+F” → The complete retrieval path | ~15 min |
| 2 | Implementing the baseline in Python → Design decisions: where does BM25 fit? | ~16 min |
| 3 | Production engineering notes → Source provenance and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Lexical retrieval is not “just Ctrl+F”

> **Reading session 1/3 · ~15 min** — Lexical retrieval is not “just Ctrl+F”. Focus on the examples and confirm the stated limitation before continuing.

### 2.1 Keyword search, inverted indexes, and relevance ranking

A literal substring search can answer a simple binary question: does this character sequence occur in the text? At small scale this may be perfectly adequate. It does not, by itself, decide which of hundreds of matching documents is the best retrieval candidate.

A lexical search engine normally performs two related jobs:

- **Candidate generation:** determine which documents contain one or more analyzed query terms, typically using an inverted index.
- **Ranking:** assign a score to each candidate and return the most promising documents in a stable order.

Think of an inverted index as the reverse of a conventional document store:

```text
Ordinary document store                         Inverted index

D1 -> "SQ-7742X device specifications"         sq-7742x    -> { D1:1 }
D2 -> "SQ-7742Y device specifications"         sq-7742y    -> { D2:1 }
D3 -> "ECONNREFUSED database runbook"           device      -> { D1:1, D2:1 }
                                               specifications -> { D1:1, D2:1 }
                                               econnrefused -> { D3:1 }
                                               database     -> { D3:1 }
```

The numbers in the posting lists are **term frequencies** (TF): how many times a term appears in that document's analyzed field. A real engine may also store token positions, offsets, field norms, doc values and other structures. The teaching implementation records term frequencies, document lengths and source IDs; it is intentionally smaller.

When the query is `SQ-7742X specifications`, the index identifies `D1` through the rare identifier and may identify `D2` through the common word *specifications*. Which one ranks first? BM25 provides a principled, explainable term-weighting rule rather than treating every match equally.

### 2.2 Exact matching depends on analysis

Before indexing, a search system transforms input text into **tokens**. Query text usually goes through compatible analysis. This step is not a cosmetic implementation detail. It defines the units that BM25 can match.

Consider these examples:

| Input | Intended treatment | Why it matters |
|---|---|---|
| `SQ-7742X` | Preserve as one identifier | Keeps close SKU variants distinct |
| `WCAG2.1` | Preserve number and dot together | Avoids confusing a standard revision with stray numbers |
| `ECONNREFUSED` | Case-fold to a stable canonical token | Makes uppercase/lowercase queries compatible |
| `HTTP/503` | May split into `http` and `503` | A trade-off: slash is not preserved by this teaching analyzer |
| `SQ7742X` vs. `SQ-7742X` | Different tokens by default | Real alias rules require an explicit decision |
| `sign in` vs. `authenticate` | Different vocabulary | Plain lexical matching has no synonym knowledge |

The lab uses a Unicode-aware tokenizer which retains a dot, hyphen or underscore **inside** a term. It case-folds tokens but performs **no stemming, stopword removal, synonym expansion, fuzzy matching, or phrase ranking**. This is one educational configuration—not the default behavior of every search engine.

Some engines support different field analyses: for instance, an exact keyword field for identifiers and an analyzed text field for descriptions. That can be safer than relying on a single all-purpose tokenizer for both product codes and natural language. Elasticsearch documents analyzer composition as character filters, tokenizers and token filters, and its keyword analyzer retains an entire input as one term. Those behaviors require explicit mapping decisions. See the primary documentation in the references.

**Engineering rule:** test the analyzer on the exact strings your users search for. If identifier integrity is a requirement, put it in your acceptance tests before tuning rank weights.

### 2.3 Boolean matching is a baseline, not the same thing as BM25

A simple baseline counts the number of distinct query tokens shared with each document:

\[
S_{\mathrm{overlap}}(d,q)=|\operatorname{unique}(q)\cap\operatorname{unique}(d)|
\]

This answers a useful question: *how many query terms occur in this document?* It does not account for document frequency, term repetition, or length. A single rare error code and a very common word both contribute `1` under this baseline.

The lab includes `boolean_search`, a matched-distinct-term counter. This name denotes a simple term-overlap baseline, **not** a complete Boolean query language supporting `AND`, `OR`, `NOT` and phrase operators. Comparing it with BM25 isolates the value of weighted lexical ranking.

## 3. The BM25 mental model

### 3.1 Three intuitions

Suppose a user searches for `ECONNREFUSED database`.

**Term frequency (TF).** A runbook mentioning `ECONNREFUSED` twice might be more topical than a generic postmortem mentioning it once. But repeating a word 30 times should not make a document 30 times more credible. BM25 gives repeated occurrences **diminishing marginal benefit**, usually called TF saturation.

**Inverse document frequency (IDF).** A rare term such as `ECONNREFUSED` may distinguish one runbook from dozens of other database documents. A common word such as `service` helps less. IDF is computed from **document frequency**—how many different documents contain the term—not from how many total times the term appears across all documents.

**Document length normalization.** A long generic architecture manual has more chances to contain query words by accident than a focused runbook. BM25 adjusts term contributions using document length relative to average field length. This is a useful bias, but it can also penalize long documents that contain valid evidence. Chunking and field structure therefore affect lexical ranking too.

These are ranking heuristics. None proves the document answers the question, was published by an authoritative source, is current, or is accessible to the user.

### 3.2 A standard single-field BM25 form

For a query with analyzed terms \(t\), a common BM25 score is:

\[
\operatorname{BM25}(d,q)=\sum_{t\in\operatorname{unique}(q)}
\operatorname{IDF}(t)\cdot
\frac{f(t,d)(k_1+1)}
{f(t,d)+k_1\left(1-b+b\frac{|d|}{\operatorname{avgdl}}\right)}.
\]

where:

- \(f(t,d)\) is the number of occurrences of term \(t\) in document \(d\);
- \(|d|\) is the document's analyzed length (number of tokens);
- \(\operatorname{avgdl}\) is the average analyzed document length in the indexed field;
- \(k_1\) controls term-frequency saturation;
- \(b\in[0,1]\) controls the degree of document-length normalization.

For this chapter we use the positive IDF form documented by Lucene's `BM25Similarity`:

\[
\operatorname{IDF}(t)=\log\left(1+\frac{N-df(t)+0.5}{df(t)+0.5}\right),
\]

with \(N\) indexed documents and \(df(t)\) documents containing \(t\). Some publications and implementations use alternative BM25/IDF variants or field-specific scoring behavior. **The exact variant and analyzer are part of your scoring contract.** Do not compare raw numbers across incompatible implementations as though they were probabilities or standardized confidences.

The required lab uses `k1 = 1.2`, `b = 0.75`, and counts each **distinct query token once**. The latter is an explicit teaching simplification: real query processors may introduce repeated-term weighting, field boosts, synonyms or multiple clauses.

### 3.3 What the parameters do

**Increasing `k1`** tends to let additional occurrences of a matched term contribute more before saturation. It does not simply multiply all scores uniformly. For two documents with the same length and term, the one with three occurrences will gain more relative to the one with one occurrence when saturation is weaker.

**Increasing `b`** increases the effect of document length. At `b = 0`, this formula ignores length normalization; at `b = 1`, it applies full normalization under this form. Neither endpoint is inherently “better.” A corpus dominated by short snippets can respond differently from one dominated by long manuals.

The historical defaults `1.2` and `0.75` are sensible starting points, not universal optimums. Real tuning needs representative, labeled queries and awareness of engine-specific semantics.

### 3.4 A small calculation

Assume there are three indexed documents and the rare term `econnrefused` appears in only one. Its IDF under the formula above is:

\[
\operatorname{IDF}(\texttt{econnrefused})
=\ln\left(1+\frac{3-1+0.5}{1+0.5}\right)
\approx 0.981.
\]

A term appearing in all three has a lower IDF:

\[
\ln\left(1+\frac{3-3+0.5}{3+0.5}\right)\approx 0.134.
\]

The rare term contributes much more *all else equal*. Now suppose the relevant document contains that rare term once, has five analyzed tokens, and the average document length is six. With `k1 = 1.2` and `b = 0.75`, the term contribution is approximately:

\[
0.981\times\frac{1\times2.2}{1+1.2(1-0.75+0.75\times5/6)}
\approx 1.052.
\]

This calculation explains the score mechanism. **A BM25 score of 1.052 is not “105.2% relevant,” an answer confidence, or a probability.** It only has ranking meaning under that collection and scoring configuration.

## 4. The complete retrieval path

```text
                               INDEX TIME
                              ----------
Trusted source documents
      |
      v
Parsing + stable source IDs          <-- Chapter 01.03
      |
      v
Analyzer (document tokens)
      |
      v
Inverted postings + TF + doc lengths + collection DF statistics
      |
      v
Versioned lexical index

                               QUERY TIME
                              ----------
User query + trusted access scope
      |
      v
Compatible analyzer (query tokens)
      |
      v
Posting-list candidate collection
      |
      v
Mandatory authorized candidate scope  <-- enforced by real application/policy
      |
      v
BM25 scoring + explainable term contributions
      |
      v
Deterministic top-k + source IDs
      |
      v
Evidence verification / later RAG context assembly
```

The diagram has two independently testable boundaries. First, **analysis must agree** between the index and queries; otherwise an exact token may disappear at the interface. Second, **authorization must come from trusted application policy**, not from an untrusted query parameter such as `tenant_id` supplied by the user. BM25 ranks permitted candidates; it is not an access-control mechanism.

### 4.1 Why an inverted index matters

A naïve implementation scans every document and counts matching tokens every time a request arrives. This can be adequate for a few examples, but it repeats text processing and cannot take advantage of sparse term distributions. An inverted index lets a query first obtain only documents containing the relevant terms, then compute their scores. The lab uses Python dictionaries and in-memory postings to make this visible. It does not simulate the compressed segment structures, posting intersections, concurrent updates or distributed optimizations of Lucene-like search systems.

### 4.2 Source identity does not disappear

A retrieval hit needs more than `text` and `score`. At minimum, it should carry a stable `doc_id` and `source_id`; in a chunked RAG system it should also preserve chunk offsets, source revision, publication state and relevant access controls. Source identity is essential for verifying that the returned text can support a later answer. A score alone cannot be cited.


> **Pause & retrieve:** Why can an analyzer lose an exact error code?

## 5. Implementing the baseline in Python

> **Reading session 2/3 · ~16 min** — Implementing the baseline in Python. Focus on the examples and confirm the stated limitation before continuing.

### 5.1 Normalize documents and inspect the analyzer

The repository uses `Document(doc_id, source_id, text)`. The `source_id` points back to the synthetic document of record; the `doc_id` identifies the searchable entry. Both are required and IDs must be unique.

```python
from bm25_lab import Document, BM25Index, analyze

documents = [
    Document("product-x", "orion://products/SQ-7742X",
             "SQ-7742X specifications for a network device"),
    Document("product-y", "orion://products/SQ-7742Y",
             "SQ-7742Y specifications for a network device"),
]

print(analyze("SQ-7742X specifications"))
# ['sq-7742x', 'specifications']

index = BM25Index(documents, k1=1.2, b=0.75)
for hit in index.search("SQ-7742X specifications", top_k=2):
    print(hit.doc_id, hit.source_id, round(hit.score, 4))
```

The central observation is not the numeric value of the score. It is that the correct product has a matching **distinct identifier token**, whereas both products share the generic word `specifications`. A term that occurs in fewer documents receives a higher IDF contribution.

Notice that `SQ7742X` (without the hyphen) is not identical to `SQ-7742X` under our analyzer. You could choose an alias or an explicit `product_id` exact-match field in production; but silently deleting punctuation from every technical identifier risks collisions, so the decision must be tested.

### 5.2 Inspect explanations instead of guessing

The implementation returns a `Hit` with a tuple of `TermContribution` values:

```python
for hit in index.search("SQ-7742X specifications"):
    print(hit.doc_id, hit.score)
    for term in hit.terms:
        print(term.term, term.term_frequency,
              term.document_frequency, term.idf, term.score)
```

A useful debugging session should answer: which tokens matched? Which terms were rare? Did a long document incur a length penalty? Was the relevant identifier analyzed as one token? Did the query contain words absent from every document? These are **testable causes**, not speculative explanations about what a model “understood.”

### 5.3 The baseline result set

The complete lab uses an **11-document synthetic corpus** and seven labeled queries. It compares BM25 with a simple matched-term-count baseline. Representative output from the executed standard-library lab is:

```text
product-id      BM25=['sku-sq7742x', 'sku-general', 'sku-sq7742y']
error-code      BM25=['error-econnrefused', 'incident-review']
acronym         BM25=['accessibility-wcag']
invoice-id      BM25=['invoice-inv7742']
login-lexical   BM25=['access-login']
paraphrase      BM25=[]
absent          BM25=[]
Mean R@3 (answerable only): 0.833
Mean MRR@3 (answerable only): 0.833
```

For these particular fixtures, the correct evidence ranks first on five of the six answerable queries. The sixth, `authenticate`, has a relevant document using *sign in* but no shared token. It returns zero. The seventh query is deliberately unanswerable, so its recall and reciprocal rank are **undefined**, not zero, because the relevance set is empty. We exclude it from the answerable-only means and inspect no-answer behavior separately.

These results **do not establish that BM25 has 83.3% recall in production**. The tiny hand-curated queries were designed to expose specific lexical strengths and weaknesses. Corpus selection, relevance labels, preprocessing and the query distribution all determine how useful a reported metric is.

### 5.4 Persisting an index is a separate responsibility

The lab can export and reload a versioned JSON snapshot:

```python
index.save("local-bm25-index.json")
restored = BM25Index.load("local-bm25-index.json")
assert restored.search("SQ-7742X") == index.search("SQ-7742X")
```

It stores source documents, parameters, analyzer version and a SHA-256 checksum. The reload reconstructs postings deterministically. The checksum detects **accidental alteration** and the analyzer marker rejects incompatible snapshots. This is not a secure signature, database transaction log, concurrency strategy, or scalable replacement for a search service. Anyone who controls the file can recompute the checksum.

The separate lesson is that the **analyzer and scoring parameters are part of the index version**. Changing tokenizer rules without rebuilding affected postings is not a harmless application redeploy. The system needs a compatible index, or a controlled reindex and cutover.

## 6. Read the experiment, not just the green checks

### 6.1 Exact identifiers are good lexical evidence

`SQ-7742X`, `ECONNREFUSED`, `WCAG2.1`, and `INV-7742` are intentionally distinctive. Under the lab's tokenizer, a matching ID produces a posting that points to the relevant document. BM25 then combines that rare signal with any common query terms. The result is both efficient for a small corpus and explainable.

However, matching an identifier still does not prove the surrounding document is current, authentic, or an adequate source for the requested action. For example, a historical incident review can contain an error code but should not necessarily outrank the current operations runbook. Source type and freshness may require additional rules or reranking. An identifier is strong **candidate evidence**, not sufficient **answer evidence**.

### 6.2 A phrase is not a bag-of-words guarantee

The BM25 teaching implementation sums contributions from distinct query terms. It does **not** check adjacency or order. Thus, a document containing `reset access key` can tie a document containing `key access reset` when their term counts and lengths are equal. A production search engine can additionally implement phrase queries, positional indexes or specialized field matching, but those are *additional features*, not properties of this simplified BM25 scorer.

**Diagnostic question:** if a user puts a phrase in quotation marks, does your API actually enforce phrase semantics, or does it merely search for the individual words? Test it before promising exact-phrase behavior.

### 6.3 The paraphrase counterexample

The corpus has a guide that describes users **signing in** and receiving a session cookie. The query `authenticate` does not share any token with that record. The lexical retriever returns nothing even though a human evaluator labels the login guide relevant.

This is not a bug in the formula. It is a **vocabulary mismatch**. A neural semantic retriever may map these expressions closer, but that is a hypothesis about a particular model. A controlled comparison must use the same corpus, query set, relevance labels and top-k, and should report both success and failure cases.

Other options include curated synonyms, domain-term expansion, a specialized query parser, and carefully designed metadata or canonical taxonomy fields. Every expansion can also introduce false matches—for example, multiple meanings of a short technical acronym.

### 6.4 Why thresholds are not portable

A BM25 score depends on collection statistics. Add thousands of documents, split one long source into many chunks, change analyzer behavior, or adjust `k1`/`b`, and scores can shift. **A BM25 score is not calibrated across indices**. Therefore, a condition such as `score > 2.0` needs evaluation in the exact deployed environment. It does not mean the evidence is “twice as good” or 200% relevant.

An especially dangerous RAG mistake is to return the first `k` lexical matches even if none contains enough information to answer the user. The core lab returns only positive-scoring matching documents, but it does not implement answer sufficiency checks. A real evidence gate belongs later in the pipeline.

## 7. Evaluation contracts

A retrieval evaluation needs **queries, relevant-document judgments, the actual ranked document IDs, and a declared metric**. The lab uses the following categories:

| Query class | Example | Intended observation |
|---|---|---|
| Exact product identifier | `SQ-7742X specifications` | Correct SKU should be retrieved, not just related specifications |
| Error code | `ECONNREFUSED database` | The relevant error runbook should rank highly |
| Standards acronym | `WCAG2.1 requirements` | Exact acronym acts as strong evidence |
| Business identifier | `INV-7742` | Invoice identifier distinguishes one record |
| Shared wording | `sign in portal` | Ordinary lexical overlap can work well |
| Paraphrase | `authenticate` | No token overlap creates a predictable failure |
| Missing evidence | `ISO-27001 retention period` | Zero results is appropriate for the synthetic corpus |

**Recall@k** asks: among all known relevant documents for a query, how many appear in the top-k? With a single relevant document and `k=3`, recall is either `0` or `1`.

\[
\operatorname{Recall@k}(q)=\frac{|\mathrm{top}_k(q)\cap R(q)|}{|R(q)|}
\]

**MRR@k** focuses on how early the **first relevant document** occurs. If the first relevant result is second, reciprocal rank is \(1/2\); if nothing relevant appears within k, it is zero for an answerable query.

\[
\operatorname{RR@k}(q)=\begin{cases}
1/\operatorname{rank}_{\text{first relevant}}, & \text{if relevant in top-k},\\
0, & \text{otherwise for an answerable query}.
\end{cases}
\]

When \(R(q)=\varnothing\), these metrics lack the denominator or first relevant result they require; the lab returns `None` and tracks those cases separately. In production, define a **no-answer false-positive measure** and check downstream behavior as well.

A good experiment distinguishes the following outcomes:

- **Correct ID, relevant source, usable evidence:** retrieval likely succeeded for this query.
- **Correct ID, but wrong version or insufficient procedure:** retrieval is not good enough for the task.
- **No lexical hit for a paraphrase:** possible vocabulary mismatch; evaluate semantic retrieval or expansion.
- **No hit where there is no relevant source:** potentially desirable abstention, not necessarily a regression.
- **Unauthorized hit:** a security failure regardless of BM25 score. The security boundary must prevent it, not merely hide it in the final answer.

The required lab measures the first and third categories and demonstrates the no-result case. It **does not certify authorization, model grounding, or end-to-end answer quality**.

## 8. Design decisions: where does BM25 fit?

| Situation | Reasonable starting point | What still needs testing |
|---|---|---|
| Product codes, serial numbers, error IDs | Exact structured field and/or identifier-preserving lexical search | Analyzer collisions, identifier formats, access and currency |
| Domain jargon and acronyms | BM25 lexical baseline | Acronym variants, analyzer, false positives |
| Natural-language paraphrases | Semantic retriever can be useful | Model-specific relevance, latency, costs |
| Mixed identifiers and paraphrases | Measure lexical and semantic baselines separately, then consider hybrid | Relative rankings, fusion, per-query regressions |
| Small, stable documentation prototype | Simple lexical baseline may be sufficient | Real query distribution, missing evidence and update needs |
| Large multilingual corpus | Language-aware analysis or tested multilingual semantic methods | Tokenization, morphology, language coverage |
| Strict permissions / tenant isolation | Trusted ACL enforcement in the storage/retrieval boundary | Policy changes, leakage tests, permitted corpus scope |

**Not every production RAG system requires hybrid retrieval.** The user-provided course transcript recommends hybrid broadly for production; that is a practical heuristic, not an evidence-backed universal rule. A system with mostly free-form questions may do well with a single vector retriever. One with exact identifiers may justify an explicit exact-match route before either general-purpose retriever. Adding a second retriever increases storage, maintenance, latency pathways and testing complexity. Choose based on measured failure cases.

The hybrid chapter in `rag.m04.c01` explains Reciprocal Rank Fusion and how to combine ranked lists. We deliberately **do not re-implement hybrid fusion here**. First understand each retrieval mode on its own.

### 8.1 Optional neural comparison

The lab includes `optional_neural_comparison.py`, which uses Sentence Transformers **only if a student separately installs the dependency and downloads a model**. It is not part of the core validated test suite. The code compares BM25 and neural cosine rankings on identical labeled queries and explicitly prints both sets of outputs.

If you run it, record model identifier and revision, library versions, hardware, analyzer settings, query labels and all errors. The results may differ across models. Do not present the optional experiment as measured in the published core report.


> **Pause & retrieve:** What does BM25 fail to learn about paraphrases without additional signals?

## 9. Production engineering notes

> **Reading session 3/3 · ~15 min** — Production engineering notes. Focus on the examples and confirm the stated limitation before continuing.

### 9.1 Index updates and freshness

A robust lexical index must keep postings and document statistics correct during inserts, updates and deletes. Otherwise document frequency, field length and query ranking drift away from the source of truth. The teaching lab rebuilds a small index from its documents; it does not provide incremental, concurrent writer semantics or real-time consistency guarantees.

A practical service usually needs a change-feed or scheduled synchronization, stable document IDs, source revision tracking, deletion propagation, backfills, and observable index-generation cutovers. A stale runbook can be dangerous even if its BM25 match is perfect.

### 9.2 Analyzer evolution is a migration

Suppose you originally split `SQ-7742X` into `sq`, `7742x`, then later switch to preserving `sq-7742x`. A document indexed with the old analyzer cannot be queried reliably with the new analyzer unless you reprocess the index or maintain compatible analysis. Persist analyzer configuration and include it in index identity, review test-query regressions, and roll out migrations deliberately.

### 9.3 Fields, boosts and exact IDs

Real engines often score multiple fields. You may reasonably give an exact identifier field priority over a free-text title or body. But this becomes **field-aware ranking** rather than the single-text-field scorer taught here. Validate field boosts against relevance labels instead of selecting extreme weights just because a few demo queries improve.

### 9.4 Tenant isolation and document-frequency statistics

A caller must not control a tenant or ACL filter merely by sending a query argument. In our lab, `allowed_ids` is only a convenience interface that assumes the IDs were computed by an **already trusted server-side policy**. The package does not implement authentication, tenant routing, roles, revocation or defense-in-depth permission checks. See `rag.m02.c03` for the authorization model.

There is a subtle additional distinction: filtering candidate IDs does **not** recompute corpus-level IDF. In the teaching implementation, the global collection statistics still influence the score of an allowed document. This is not a proof of statistical isolation, and strict isolation may require separate indexes or appropriately configured search architecture. Do not claim complete cross-tenant protection from a top-k ID filter.

### 9.5 Latency, storage, and operational cost

BM25 uses indexing work and storage for postings and statistics. Its retrieval generally does not require an LLM or embedding API call at query time. However, search is not “free”: parsing, index writes, language analysis, term expansion, posting-list traversal, result pagination, and distributed coordination consume CPU, memory, I/O and maintenance capacity.

Useful observability fields include index/analyzer version, token count, candidate count, results returned, zero-result rate, query class, retrieval latency, and relevance metrics from safe labeled samples. Protect sensitive queries, identifiers and document content in logs. A query may contain personal or business-sensitive values; do not log raw data by default.

### 9.6 Typical failure table

| Symptom | Likely cause | Verification |
|---|---|---|
| Exact SKU cannot be found | Punctuation splitting or inconsistent index/query analysis | Inspect actual indexed/query tokens |
| Common word overwhelms identifier | Wrong analyzer, missing ID field, unexpected boosts | Inspect term contributions and field configuration |
| Paraphrase returns zero hits | Vocabulary mismatch | Compare with labeled semantic queries |
| New documents rank strangely | Changed corpus DF or length distribution | Reproduce with pinned index revision |
| Relevant runbook ranks under incident review | Both share terms; no source-type or freshness factor | Review judgments, metadata, ranking policy |
| Wrong tenant's record appears | Missing trusted policy enforcement | Authorization negative test; stop release |
| Result has good lexical score but wrong answer | Matching terminology does not imply answer sufficiency | Inspect supporting evidence and answer grounding |
| Document disappeared after a tokenizer update | Analyzer/schema mismatch, missing reindex | Check index version and migration plan |

## 10. Exercises and knowledge checks

### Exercise 1 — Explain BM25 numerically (Core)

Take a term present in one of three documents and a term present in all three. Compute their IDF values with the chapter's formula. Then identify how changing `k1` and `b` affects the term contribution of a short versus a long document.

**Passing evidence:** correct values of approximately `0.981` and `0.134` for the two IDFs; a clear distinction between TF saturation and length normalization; no probability interpretation.

### Exercise 2 — Break the analyzer deliberately (Core)

Run the supplied query `SQ-7742X` and then `SQ7742X`. Show the tokens produced for both. Propose two remedies: (a) a curated alias policy and (b) a separately indexed exact `product_id` field. Which one is safer for this data, and what negative tests would prevent merging distinct IDs?

**Passing evidence:** reproducible token output, explanation of punctuation policy, one collision test for the proposed normalization.

### Exercise 3 — Compare ranking baselines (Core)

Use the JSON report to compare BM25 and matched-term count for `SQ-7742X specifications`, `ECONNREFUSED database`, and `authenticate`. Inspect the matching-term contributions for the first two queries. Why does the third query fail even if the login document is relevant to a human?

**Passing evidence:** score-component or IDF-based interpretation, relevance labels, and an explicit vocabulary-mismatch explanation.

### Exercise 4 — Evaluate a change (Core)

Experiment with two `b` settings (`0` and `1`) and two `k1` settings (`0.5` and `2.0`) using the same documents and labeled queries. Compare both scores **and rankings**. If the ranking does not change, do not claim an improvement.

**Passing evidence:** parameter matrix, reproducible top-k results, one paragraph interpreting trade-offs and absence of an asserted universal winner.

### Exercise 5 — Neural comparison and retrieval selection (Recommended)

Run the optional Sentence Transformers experiment in a separately pinned environment and compare its rankings with BM25 for the seven queries. Pay particular attention to identifiers, the *authenticate* paraphrase and the deliberately absent retention-policy query. Explain why a neural retriever may return *some* nearest neighbor even when none is relevant.

**Passing evidence:** model/runtime identifiers, actual measured results, evaluation labels, limitations, and a proposed routing or hybrid hypothesis. **Do not copy the synthetic core measurements and label them a neural benchmark.**

### Exercise 6 — Production migration decision (Extension)

Design a search schema containing title, body and an exact product-ID field for Elasticsearch, OpenSearch or another supported engine. Show how you would test index and search analysis, policy-filtered retrieval, reindexing, and identifier collisions before migration. A successful schema review does not require deploying a paid service.

**Passing evidence:** field mapping rationale, migration plan, tenant/ACL boundary, and a small acceptance-test matrix.

## 11. Assessment rubric

| Criterion | Points | Passing evidence |
|---|---:|---|
| Tokenization and identifier correctness | 20 | Analysis settings explicit; exact-code and collision tests |
| BM25 mechanics | 25 | TF/DF/IDF and length effects correctly explained; valid score decomposition |
| Working implementation | 20 | Lab executes from clean extracted ZIP; deterministic rankings and green tests |
| Evaluation and failure analysis | 20 | Labeled queries, metric interpretation, no-answer and paraphrase cases |
| Production judgment | 15 | Boundaries, migrations, authorization, scores and baseline selection discussed |
| **Total** | **100** | **Suggested pass: 75/100, with no critical security misconception** |

The rubric is an educational assessment, not a certification of search-service reliability or data-access security.

## 12. Summary and next step

- Lexical retrieval matches **analyzed tokens**, so tokenization is part of the retrieval contract. Product IDs and technical codes deserve dedicated tests.
- BM25 scores document candidates using **TF saturation, IDF and document-length normalization**. Scores rank candidates; they are not confidence or truth estimates.
- Explainability is a first-class advantage: you can inspect which terms matched, how rare they were, and how document length affected the score.
- The synthetic lab's strengths on codes and its failure on the *authenticate* paraphrase are **properties of this controlled example**, not universal BM25 or embedding benchmarks.
- Authorization, freshness, provenance and evidence sufficiency are separate engineering requirements. A relevant-looking search score does not satisfy them.
- A lexical baseline is worth measuring before adding multi-retriever complexity. Hybrid retrieval belongs in a later chapter, not as a mandatory requirement for the first RAG prototype.

**Next:** `rag.m02.c05 — A Minimal End-to-End RAG Baseline`. That chapter joins indexing, retrieval, context assembly and answer generation with explicit evidence, keeping a vector-based baseline and the BM25 comparator separately measurable.

## 13. Source provenance and further reading

### Primary teaching source: user-provided transcript

**`Production-RAG.txt`, approximately 1:54:40–2:09:22, especially 1:57:21 (line 886).** The instructor introduces the limitations of a vector-only search for identifiers, acronyms and error codes, presents BM25 as the lexical alternative, and later demonstrates a two-retriever comparison. This supplies the **motivating problem, source examples, and curricular sequence**.

The transcript simplifies BM25 as “counting words,” suggests embeddings do not know exact codes, and recommends hybrid broadly for production. We preserve those points as teaching prompts, **not as universal technical conclusions**: the present chapter expands and qualifies them using the BM25 formula, analyzer contracts and evaluation methodology. The transcript does not provide this chapter's Python implementation, numeric dataset, or test outcomes; these are original teaching artifacts.

### Technical verification — primary documentation

1. **Apache Lucene — `BM25Similarity`**: https://lucene.apache.org/core/9_12_0/core/org/apache/lucene/search/similarities/BM25Similarity.html — positive IDF formula, `k1`, `b`, document length, default values. Consulted 2026-11-24. Lucene 9.12 API is used as an explicit reference variant, not a claim that every engine version scores identically.
2. **Elasticsearch — similarity settings**: https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity — BM25 configuration and scoring context. Consulted 2026-11-24.
3. **Elasticsearch — Anatomy of an analyzer**: https://www.elastic.co/docs/manage-data/data-store/text-analysis/anatomy-of-an-analyzer — character filters, tokenizers and token filters. Consulted 2026-11-24.
4. **Elasticsearch — Keyword analyzer**: https://www.elastic.co/docs/reference/text-analysis/analysis-keyword-analyzer — exact whole-field tokenization and field-type considerations. Consulted 2026-11-24.
5. **Sentence Transformers — Semantic Search**: https://www.sbert.net/examples/sentence_transformer/applications/semantic-search/README.html — guidance for separately encoded query/document vectors; informs the optional experiment only. Consulted 2026-11-24.
6. **Robertson & Zaragoza (2009), *The Probabilistic Relevance Framework: BM25 and Beyond***: https://doi.org/10.1561/1500000019 — foundational treatment of probabilistic relevance and BM25 variants. This is further reading, not a source of the lab's measured results.

### Original executable teaching artifacts

`career-forge-rag-m02-c04-lab/` contains an 11-document synthetic corpus, seven labeled queries, a standard-library inverted index, positive-IDF BM25 scorer, exact-ID analyzer policy, score explanations, matched-term baseline, metrics, checksum/versioned snapshot, an optional unexecuted neural comparison, and automated tests. The numerical results in this chapter were produced by this fixture, **not by an external benchmark or live enterprise corpus**.
