---
id: rag.m04.c04
guide: production-rag
module: rag.m04
title: Query Rewriting, Decomposition and Routing
subtitle: Change what the retriever searches for without changing what the user asked
level: advanced
kind: architecture
priority: recommended
estimated_read_minutes: 55
estimated_lab_minutes: 95
prerequisites:
- rag.m03.c03
recommended_background:
- rag.m02.c04
- rag.m04.c01
- rag.m04.c02
learning_objectives:
- Distinguish query rewriting, multi-query, decomposition, and routing by mechanism and risk.
- Build auditable, authorized transformations preserving identifiers, negation, and user intent.
- Compare ranking, multi-evidence coverage, overhead, and regressions on fixed cases.
- Specify fallbacks for semantic drift, incorrect routing, and other failures.
source_topics:
- RAG-12
source_coverage: partial
verification_status: source-transcript-reviewed; external-primary-references-reviewed; offline-lab-tested
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-24
language: en
lab_path: ../labs/rag.m04.c04/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m04.c04.zip
source_original_sha256: 9fe6c24ebf6bc4162f875cf2022b7f28fe2d041070f2a04c33e566ab7c792a26
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 4
study_guide_path: ../study-guides/rag.m04.c04.md
---

# Query Rewriting, Decomposition and Routing

> **Engineering question:** The knowledge base contains the right evidence, yet a user's wording causes the retriever to miss it. Should you rewrite the question, send multiple searches, split it into smaller questions, or choose a different source—and how will you know whether that change helps?

A technical assistant receives the question, **“Where is the guidance for console sign-in?”** Its knowledge base contains a document titled *Admin Console Access*, explaining enterprise SSO login. Another document explains password recovery; a third covers API authorization tokens. A lexical search for the original question may rank the password-recovery document first and omit the correct SSO instructions from the first two results.

One option is to rewrite the search query to **“admin console sign in enterprise SSO.”** Another is to search several related phrasings and combine the results. Neither requires changing the original user question that the answer generator must ultimately address. Both may improve recall—but either may also introduce a wrong account, document version, identifier, action, or assumption.

Now consider **“Compare audit-log retention and customer-deletion windows.”** The answer requires *two* documents: one for audit logs, one for deleted customer profiles. A single top-two search can return a distractor about SOC2 evidence. Splitting the request into two separately searched subquestions can recover both sources. That is a different intervention from paraphrasing.

Finally, a request for an invoice should ordinarily search the billing collection, while an incident question should search runbooks. Choosing a collection is **routing**, not rewriting. And choosing a collection is **not** granting the requester permission to read it.

In this chapter, you will design a controlled query-processing layer, implement four transformations alongside an unmodified baseline, inspect both improvements and regressions, and establish the evidence required before enabling any transformation in production.

---

## 1. Outcomes and prerequisites

By the end, you should be able to:

1. Distinguish query rewriting, multi-query, decomposition, and routing by mechanism and risk.
2. Build auditable, authorized transformations preserving identifiers, negation, and user intent.
3. Compare ranking, multi-evidence coverage, overhead, and regressions on fixed cases.
4. Specify fallbacks for semantic drift, incorrect routing, and other failures.

**Required prerequisite:** Retrieval Metrics That Answer Different Questions (M03/C03). The chapter recaps the minimal BM25 and ranking concepts needed from earlier modules. Hybrid Search (M04/C01) and Reranking (M04/C02) are helpful extensions, not mandatory gates.

**Learning evidence:** Submit the lab's `results.json`, a query-level comparison of one improvement and one regression, a description of a multi-document question requiring decomposition, a security-boundary diagram, and a reasoned decision on which strategies should remain enabled.

**Lab contract:** Python standard library only, 18 invented documents (17 for the `atlas` tenant and one for a separate `zenith` tenant), 16 invented queries (six development, ten test), and 14 answerable queries with predefined relevant-document IDs. Its lexical retrieval is **real BM25**, but transformations are **curated, prewritten strings** replayed from a fixture: this is not an LLM query rewriter, a semantic router, a production authorization system, or an end-to-end generated-answer experiment.

### 1.1 Source attribution and verification boundary

The supplied `Production-RAG.txt` transcription demonstrates **multi-query retrieval** around **3:06:49–3:09:26**: one user question becomes multiple paraphrases, each is searched, and distinct retrieved documents are combined. The instructor specifically observes extra embedding calls and their cost. The transcript also frames advanced retrieval patterns around **3:03:34–3:05:19** and notes changing LangChain package paths.

That directly supports multi-query expansion as a course topic. It does **not** by itself establish a complete architecture for query decomposition, routing security, benchmark design, or reliable intent-preserving rewriting. We extend those areas using primary LlamaIndex query-transformation documentation, current search-engine references, information-retrieval research and an explicitly original educational fixture. The transcript is a teaching source, not proof that a named library API will remain stable or that a particular strategy wins across datasets. See references [1]–[8].

---


> **Study route (pedagogical edition v1.2).** This chapter has 4 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Query quality and retrieval quality are not the same problem → Query decomposition: several information needs, not just synonyms | ~17 min |
| 2 | Routing: select a collection or tool, not an authorization level → An experiment that exposes both gains and regressions | ~15 min |
| 3 | Implementation: the auditable query pipeline → Production decisions: guardrails, observability and fallbacks | ~15 min |
| 4 | Troubleshooting playbook → References and evidence provenance | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 2. Query quality and retrieval quality are not the same problem

> **Reading session 1/4 · ~17 min** — Query quality and retrieval quality are not the same problem. Focus on the examples and confirm the stated limitation before continuing.

A retrieval failure can occur even if the index is healthy, the document has been ingested, and the embedding model or BM25 engine is operating as designed. Search is an interaction between a query representation and a document representation. When those representations are mismatched, the correct document may score poorly.

Consider these examples:

| Symptom | Original query | Corpus terminology | Candidate intervention |
|---|---|---|---|
| Vocabulary mismatch | “How do I log in?” | “Enterprise SSO sign-in procedure” | Rewriting or synonym expansion |
| Multiple requirements | “Compare log retention and deletion” | Separate policy documents | Decomposition |
| Different knowledge domains | “When is invoice INV-7742 due?” | Billing records, technical docs | Routing to billing |
| Identifier-sensitive lookup | “What happened in DB-741?” | `DB-741` incident record | Preserve identifier; usually search directly first |
| Truly underspecified | “Which retention policy applies?” | Many retention policies | Ask for clarification or preserve uncertainty |
| Missing evidence | “What is Madrid's weather tomorrow?” | Internal technical documentation only | Recognize that retrieval cannot manufacture a source |

Notice the last two rows. **Not every question should be rewritten into an answerable question.** If the required fact is not in the corpus, a generated paraphrase may produce a convincing but irrelevant result. Query transformation can create false confidence by making *something* match.

There are at least four independent variables in a retrieval experiment:

- **The user information need:** what was actually requested and what constitutes a correct response.
- **The search expression:** the string or structured query submitted to the retriever.
- **The search scope:** authorized collections and metadata restrictions selected by the application.
- **The relevance judgments:** which document IDs contain the evidence required to answer.

You may change the second variable, and you may select among already authorized portions of the third. You must **not silently change the first**. The fourth must remain frozen during a controlled comparison, or the experiment no longer measures the same task.

### A minimal mental model

```text
                         +------------------------+
User's original question | Query-analysis layer   |
------------------------>| preserve intent        |
                         | choose transformation  |
                         +-----------+------------+
                                     |
                      +--------------+---------------+
                      |              |               |
                 Rewritten       Subquestions      Route(s)
                  query           / variants        / scope
                      |              |               |
                      +--------------+---------------+
                                     |
                          Authorized retrieval
                                     |
                          Merge / coverage check
                                     |
                            Original source IDs
                                     |
                  Answer the ORIGINAL user question
```

This pipeline does not require a planning agent. Fixed rules, a small classifier, a structured LLM call, or a deterministic workflow can choose a strategy. The decision is architectural: introduce as little dynamic behavior as the failure mode warrants.

---

## 3. Query rewriting: a single search expression, changed

**Rewriting** produces a new search expression intended to preserve the original information need while making retrieval more effective.

Let the original question be \(q\). A rewrite function \(T\) yields \(q' = T(q)\). You then search with \(q'\), while the downstream answer still addresses \(q\):

```text
Original: "What is the login procedure?"
Rewrite:  "admin console sign in enterprise SSO login workflow"
```

The rewritten query contains corpus-specific terms that may not be present in the original phrasing. This can help lexical retrieval and can sometimes help semantic retrieval by reducing ambiguity. A rewrite can normalize terminology, correct misspellings, add a trusted acronym expansion, or remove conversational filler.

### 3.1 Rewriting is not answer generation

A query transformer is not being asked to answer the question. A safe contract returns **search candidates**, not externally accepted facts. Consider this dangerous transformation:

```text
Original: "What is the amount on invoice INV-7742?"
Unsafe:   "amount on invoice INV-8842"
```

The second string is a valid search query and may rank a real invoice first, but it refers to the wrong invoice. A normal relevance scorer cannot know that the new identifier is forbidden unless the application preserves the source request and checks invariants.

The lab uses a deliberately narrow defensive check:

```python
from query_lab.core import rewrite_guard

accepted, reason = rewrite_guard(
    "What is the amount on invoice INV-7742?",
    "amount on invoice INV-8842",
)
assert not accepted
assert reason == "identifier_changed"
```

Likewise, dropping **“without”** from *“diagnose database latency without restarting the database”* changes the user's intended constraint. The demo rejects that specific kind of removal.

These are **necessary local checks for this fixture, not sufficient semantic safety**. The guard recognizes only the patterns it was built to recognize. It does not protect all dates, names, numbers, negation paraphrases, units, conditions, permissions or language-specific nuances. An LLM could change *“audit logs”* to *“SOC2 evidence”* while satisfying every syntactic check. Production requires stronger task-specific validation and evaluation.

### 3.2 What to preserve

Before enabling automatic rewriting, identify the terms for which replacement changes the information need:

- Exact identifiers: invoice IDs, issue numbers, part codes, ticket IDs, resource names.
- Named entities: customer, service, organization, region, product, environment.
- Constraints: versions, dates, time windows, units, comparison baselines.
- Logical polarity: **not**, **except**, **only**, **without** and equivalent expressions.
- Intent: retrieve policy, compare policies, perform action, explain incident, or request a summary.
- Scope: tenant, project, legal entity, sensitivity label, and access policy.

Do not insert a missing entity as a guess. If a question is ambiguous between several products, disambiguation may be better than aggressively expanding the query.

### 3.3 When rewriting is a poor choice

Do not rewrite merely because you can. Direct exact-identifier queries often work well with BM25. Rewriting may add expensive latency without affecting the relevant rank. In other cases it introduces a false synonym or wrong version. A robust default can be: **try direct retrieval first; rewrite on a diagnosed symptom; compare and retain the original request for audit and fallback**.

This is not a universal gating algorithm. Some services use query rewrite as a first-class search feature; others gate it on query classification or measured retrieval quality. What matters is a justified trigger and a measurable regression policy. Microsoft documents query-rewrite support in Azure AI Search as a specific semantic-ranking capability, not a general guarantee of relevance improvement [3].

---

## 4. Multi-query expansion: several views of the same need

**Multi-query retrieval** submits several alternative queries against a retriever and merges the candidate results. It can increase the chances of matching a relevant document when one wording is unlucky.

For a question \(q\), generate \(q_0=q, q_1,\ldots,q_m\). Each search returns an ordered list \(R_i\), and an aggregation step creates a unique candidate set or fused ranking.

```text
"Where is the guidance for console sign-in?"
       |                |                     |
 Original query   "enterprise SSO"   "admin console login workflow"
       |                |                     |
    BM25              BM25                   BM25
       +----------------+---------------------+
                         |
                  rank fusion / union
                         |
                 authorized source IDs
```

Two designs are often confused:

1. **Unique union:** combine documents found by the independent searches and remove duplicates; ordering is a separate design choice.
2. **Rank fusion:** combine the order information from the searches, possibly promoting documents that are ranked well across several query variants.

For example, Reciprocal Rank Fusion (RRF) assigns each document a score of the form

\[
\operatorname{RRF}(d) = \sum_{i : d \in R_i}\frac{1}{c+\operatorname{rank}_{R_i}(d)}.
\]

Here \(c\) is a smoothing parameter, commonly 60 in demonstrations, and ranks are one-based. **RRF scores are ordering signals, not probabilities that a document is correct.**

The offline lab uses RRF for multi-query results, keeps the original question in the query set, and caps the expansion at **four total searches**. The extra searches are a genuine cost: more search requests, more opportunities for duplicates, and potentially more candidate documents for downstream reranking and context assembly.

This mirrors the multi-query mechanism shown in the course transcription. The current LangChain reference lists `MultiQueryRetriever` under `langchain-classic`, describing the generated-query-and-unique-union behavior [2]. That API is an illustrative implementation option, **not** a required dependency for this chapter. In production, validate package versions and avoid architecting around deprecated import paths.

### 4.1 Why expansion can hurt

Expansion can introduce a popular but wrong related concept, drown out rare exact identifiers, or amplify a distractor mentioned in several paraphrases. RRF may reward repeated mistaken matches. Query variants should be stored in a trace, bounded in count, and evaluated individually when a regression appears.

An increase in the number of retrieved documents is not itself an improvement. The relevant question is whether the **correct evidence** moved into the usable result window, at an acceptable incremental cost.

---

## 5. Query decomposition: several information needs, not just synonyms

Decomposition is appropriate when one user question contains **multiple separately retrievable facts or operations**. A rewrite changes how a single need is expressed. Decomposition produces a set of **different needs** that contribute to a combined answer.

Example:

```text
Original: "Compare audit-log retention and customer-deletion windows."

Subquestion A: "audit log retention 90 days"
Subquestion B: "customer data deletion after 30 days"
```

In a real system, a search-oriented decomposer might generate **“audit-log retention period”** and **“customer-data deletion time window”** rather than including the answers “90 days” and “30 days.” In this fixture, the fully specified subqueries were *authored offline using known synthetic documents to make the retrieval experiment deterministic*. **That is a favorable, oracle-like condition**, and the measured gains are not proof that an automatic decomposer can infer those terms without already knowing the answers. This limitation is important enough to record in the result interpretation.

There are two stages to decomposition:

1. **Subquestion selection:** identify all evidence requirements without inventing new requirements.
2. **Evidence aggregation:** retrieve and preserve documents corresponding to the separate requirements.

You can be successful at the first stage yet still fail the second. If top-k truncation lets one subquestion dominate the final ranking, an answer may include only part of the requested comparison.

### 5.1 Multi-evidence coverage

For a question with a set of required source IDs \(G_q\) and retrieved IDs in the top \(k\), \(R_q^{(k)}\), define complete-evidence coverage:

\[
C_q@k = \mathbf{1}\big[G_q \subseteq R_q^{(k)}\big].
\]

This metric equals **1 only when every predefined necessary source** appears in the final top-k set. It is different from ordinary Hit@k, which succeeds if *at least one* relevant source is returned.

If \(G_q=\{d07,d08\}\) and the retriever returns \(\{d07,d12\}\), then:

- Hit@2 is **1**, because one required source was found.
- Complete-evidence coverage@2 is **0**, because `d08` is absent.

This distinction matters for compare-and-contrast questions, procedures requiring several documents, and tasks that need both a policy and an exception. The fixture treats both gold IDs as necessary, but such judgments may be context-dependent in a real study.

### 5.2 Interleaving rather than pretending one ranking answers everything

The lab retrieves each subquestion separately, then uses **round-robin interleaving**: take the first candidate from each subquestion, then their second candidates, and so on, removing duplicate document IDs. With top-2 and two subquestions, the strategy reserves an opportunity for both information needs.

This is an editorial engineering choice, not a standard theorem or a claim that interleaving always beats RRF. Interleaving can also give a poor subquestion an overly generous share of the final context. A production system may instead use per-subquery quotas, weighted merging, a dependency-aware selection stage, or reranking of a broader union. Evaluate which choice matches the task.

Decomposition introduces an additional integration obligation: **the final answer must reconcile the retrieved facts without conflating timeframes, entities, or conditions**. That synthesis is not implemented in the mandatory lab. The LlamaIndex documentation explicitly distinguishes subquestions and routing as different query transformations [1, 4].

### 5.3 When not to decompose

Decomposition is excessive for a simple ID lookup. It can worsen latency and introduce more failure points. It can be actively wrong when a sentence is a single conditional question that loses its constraint after splitting, for example, *“What is the rollback plan when the database is degraded but writes are still succeeding?”* The condition must survive every subquestion.

A practical rule: decompose only when separate evidence requirements can be named, tested and recombined without losing their relationship.

---


> **Pause & retrieve:** Which identifiers or negations must survive rewriting?

## 6. Routing: select a collection or tool, not an authorization level

> **Reading session 2/4 · ~15 min** — Routing: select a collection or tool, not an authorization level. Focus on the examples and confirm the stated limitation before continuing.

Routing chooses **where** a query should be searched. It may select an incidents index, a policies collection, a billing database, a structured API, or several compatible knowledge sources. A router can be rule-based, classifier-based, semantic, or LLM-assisted.

```text
                  Original user request
                           |
                        Router
               ____________|____________
              |            |            |
          incidents      billing      policies
           runbooks      invoices     governance
              |            |            |
         verified collection-level permission checks
              |____________|____________|
                           |
                     retrieval result
```

In the fixture, some questions carry a **curated route label**, such as `billing` for an invoice lookup. No classifier is trained or invoked. This isolates the behavior of scoping the search to a collection.

Routing and metadata filtering can improve precision by removing irrelevant candidate domains. But a wrong route can eliminate the only source that answers the question. Our test fixture deliberately routes an invoice-dispute question to the `policies` collection even though its correct evidence is in `billing`. The route therefore causes a regression.

### 6.1 A route must never grant access

A query string or model-generated route is **untrusted input**. It must not define the tenant's identity or choose a privileged collection outside the user's verified permissions.

A safe design separates:

- **Identity and permissions:** derived from authenticated application state and enforced before document return.
- **Routing preference:** a query-analysis suggestion about which of those authorized indexes may be useful.
- **Retrieval:** constrained by both the verified identity and the authorized resource set.

The lab's `AccessContext` represents a **trusted test fixture**, not real authentication. The in-memory search filters documents to the matching tenant and rejects collection scopes outside those allowed by that fixture. A maliciously proposed route cannot expand the allowed set. A production design needs actual authentication, authoritative ACLs, policy enforcement at source boundaries, and revocation semantics. **One further limit of this teaching index:** its BM25 document-frequency statistics are computed over the complete synthetic corpus, including the other tenant, even though result rows are filtered. Strict tenant-isolation requirements may require per-tenant indexes/statistics, independently enforced access policies, and side-channel analysis; a returned-ID check alone is not a full isolation proof.

Even if the app retrieves all candidates and filters the final top-k afterward, sensitive content may already have passed through ranking, observability, caching or model prompts. Authorization belongs before those downstream stages. See the security material from M02/C03.

### 6.2 Do not confuse routing with autonomous agents

A selector that returns one of `{incidents, billing, policies, developer}` is a router. It does not become an agent because it uses an LLM. An agent adds independent action selection and iterative control, which is unnecessary for many retrieval applications. Start with an explicit workflow; add more autonomy only if the task justifies it.

---

## 7. An experiment that exposes both gains and regressions

We now compare five modes over the same frozen synthetic documents and questions. We keep the original question, gold IDs, BM25 parameters, tenant fixture, collection definitions and top-k limit fixed.

| Mode | Search query or scope change | Merge policy | Additional work |
|---|---|---|---|
| `direct` | None | BM25 top-2 | One search |
| `rewrite` | Replace with one prewritten candidate, or fall back on guard failure | BM25 top-2 | One search; rewrite preparation not billed in offline lab |
| `multiquery` | Original + up to three prewritten variants | RRF top-2 | Up to four searches |
| `decompose` | One or more prewritten subquestions | Round-robin top-2 | One search per subquestion |
| `route` | Select one or more authorized collections | BM25 top-2 | One search; routing preparation not billed in offline lab |

For the same question, a route can be combined with rewriting or decomposition in production; the required lab evaluates each intervention **separately** to isolate its contribution. This is intentional. Testing every possible stack at once makes it difficult to explain which change improved the result.

### 7.1 Baseline and fixture integrity

The corpus contains **18 documents** across four collections: `billing`, `developer`, `incidents`, and `policies`. One billing document belongs to a different tenant, and an invoice identifier deliberately overlaps across tenants. A frozen SHA-256 hash records the corpus and question snapshot. The test set contains **ten questions, nine answerable and one unanswerable**; the development set contains six questions, five answerable and one unanswerable.

The unanswerable questions are excluded from the denominators for retrieval-ranking metrics, **not declared successfully abstained**. The lab does not generate answers or compute an abstention score. A search hit on an unanswerable question is a warning to evaluate the answer layer, not a contradiction in the metrics.

### 7.2 Exact metric meanings

For a query with at least one gold document, Hit@2 records whether any gold document appears in the first two results. MRR@2 is the reciprocal rank of the first gold document, or zero if none appears in top-2. Complete-evidence coverage@2 requires **all** gold documents in those two results. Every statistic here is computed from **explicit IDs**, not a similarity threshold or an LLM's opinion.

Averaging over answerable queries produces the following actual lab output:

| Strategy | Test Hit@2 | Test all-evidence@2 | Test MRR@2 | Retrieval calls across 10 test questions |
|---|---:|---:|---:|---:|
| Direct | 0.889 | 0.667 | 0.889 | 10 |
| Rewrite with guard | 1.000 | 0.778 | 1.000 | 10 |
| Multi-query | 1.000 | 0.778 | 1.000 | 12 |
| Decompose | 0.889 | **0.889** | 0.889 | 14 |
| Route | 0.778 | 0.667 | 0.778 | 10 |

These values are reproducible on the supplied *synthetic* fixture. They are not external benchmarks, projected production gains or LLM quality estimates. The rewrite experiment is deliberately favorable: the curated replacement strings include relevant terminology. The decomposition experiment is also favorable because its subqueries are written with knowledge of the synthetic source contents. The wrong-route example is deliberately adverse.

### 7.3 Read the individual cases, not only averages

**Case q07 — paraphrase helps.** The original console sign-in question misses the correct SSO document in top-2. A curated rewrite and the multi-query union find it. Hypothesis: the text in the source uses terms absent from the original search phrase. Confirm by comparing the retrieved document IDs and search strings.

**Case q08 — decomposition helps completeness.** The baseline returns `d07` (audit logs) and `d12` (SOC2 evidence); it misses `d08` (customer deletion). Decomposition retrieves `d07` and `d08`, satisfying both independent requirements. A conventional Hit@2 would not adequately reflect this improvement, because the baseline already retrieved one correct document.

**Case q10 — complex operational comparison.** The direct top-2 returns the rollback document and an unrelated password document. Decomposition returns the incident-recovery document and the rollback document. The important change is **complete-evidence coverage**, not merely first-hit rank.

**Case q15 — routing hurts.** The original invoice-dispute query finds the correct billing policy. The curated router chooses `policies` instead of `billing`, and the answer source disappears. A strict router should support an explicit fallback or multiple authorized routes when confidence is insufficient, rather than silently asserting that its first choice is correct.

**Cases q02 and q11 — identifier drift.** The prewritten rewrite swaps `INV-7742` and `INV-8842`. The conservative guard detects the change and sends the original query to BM25. The report also runs **unsafe diagnostic copies** of those rewrites, showing how the wrong invoice rises to first position. The unsafe paths are never part of the approved aggregate metrics.

**Case q16 — negation drift.** A candidate rewrite removes “without” from a question about diagnosing database latency without restarting. The guard rejects the rewrite. This illustrates intent preservation at the search-expression boundary, not a complete semantic validator.

**Case q06 — a dangerous ambiguity.** A query asks which compliance policy applies but never names a specific regime. The prewritten rewrite inserts a specific SOC2 document. The syntactic guard accepts it because no explicit ID or negation changed. **This is a false assumption the guard cannot catch.** No relevant gold document is defined for this underspecified case; further evaluation or clarification would be required before answering.

### 7.4 Cost and latency: what this lab can actually tell you

The lab measures **retrieval-call counts** and the number of words across submitted search expressions. It does not measure realistic network latency, LLM token usage, provider charges, or cross-encoder inference time. In fact, curated transformations require **zero LLM calls** in this experiment because the strings are already in the fixture.

For a real implementation, an approximate serial-path budget is:

\[
T_{\text{request}} \approx T_{\text{transform}} + \sum_{i=1}^{m}T_{\text{search},i} + T_{\text{merge}} + T_{\text{rerank}} + T_{\text{generate}}.
\]

If searches run in parallel, the search contribution is closer to the slowest participating request, plus scheduling and coordination overhead, rather than the simple sum. Actual p50/p95, error rates and cost must be measured with the chosen deployment and traffic mix. Billing must use provider token counts and pricing, not the fixture's whitespace-token proxy.

---


> **Pause & retrieve:** When would decomposition add searches without improving evidence coverage?

## 8. Implementation: the auditable query pipeline

> **Reading session 3/4 · ~15 min** — Implementation: the auditable query pipeline. Focus on the examples and confirm the stated limitation before continuing.

### 8.1 Run the lab

The folder `career-forge-rag-m04-c04-lab/` contains `query_lab/core.py`, a frozen JSON fixture, a CLI, tests, and generated report files.

```bash
cd career-forge-rag-m04-c04-lab
python run_lab.py --output results.json
python -m unittest discover -s tests -v
```

No pip install, model download, GPU, API key, network access or vendor account is needed. Python 3.10+ is supported; the implementation uses only the standard library.

### 8.2 The access boundary is outside the rewriter

In the minimal implementation, the application supplies a trusted `AccessContext`. A search cannot request a tenant different from that context, and selecting a collection outside `allowed_collections` raises an error.

```python
from query_lab.core import AccessContext, BM25, Document

access = AccessContext(
    tenant_id="atlas",
    allowed_collections=frozenset({"billing", "developer"}),
)

# The index contains multiple tenants, but retrieval only returns
# documents whose tenant and collection satisfy the trusted context.
```

**Important:** manually constructing this object in Python is not authentication; it illustrates where a production service would insert claims from its identity provider and authorization layer. Tests verify the fixture's enforced constraints. An actual service must prevent the client or the model from minting a more privileged context.

### 8.3 Keep the original question immutable

A transformed search must not replace the user's request in logs, evaluation labels or answer synthesis:

```python
from query_lab.core import run_strategy

# Here `case` is a validated fixture containing original query,
# labels and offline transformation suggestions.
result = run_strategy(index, case, "rewrite", access)

assert result["retrieval_calls"] == 1
print(result["calls"][0]["query"])  # submitted search string
print(case["query"])                 # unchanged user question
```

The result contains `ids`, `hits`, `calls`, `decisions`, `retrieval_calls` and `additional_query_words_proxy`. Each hit carries the **original source path**. The query suggestion is not a citation and is not itself evidence of any fact.

### 8.4 Compose and inspect a strategy decision

In a production API, prefer a typed schema that distinguishes a query string from collection selection. An illustrative version is:

```python
from dataclasses import dataclass
from typing import Literal

@dataclass(frozen=True)
class RetrievalPlan:
    strategy: Literal["direct", "rewrite", "multiquery", "decompose", "route"]
    original_question: str
    search_queries: tuple[str, ...]
    requested_collections: frozenset[str]
    max_search_calls: int = 4
```

The plan is a **suggestion subject to application validation**. The application checks query count and length, identifier and negation invariants, whether decomposition preserves the information requirements, and whether requested collections are authorized. If the candidate fails, the system uses an authorized baseline or asks for clarification, depending on the failure.

The required lab does not call an LLM for plan generation. This separation makes it straightforward to add a local or hosted model later without confusing model behavior with the deterministic retrieval implementation.

### 8.5 Understand the score and merge stages

The BM25 implementation computes a lexical score for each document and returns a deterministic ordering of candidates. That score is not mixed numerically with model probabilities or RRF ranks. `rank_fusion()` builds a new rank-based score from multiple lists; `interleave()` gives separate subquestions turns in the final list.

Comparing results from these two merge policies can be a useful extra experiment. Because the algorithms reward different properties, there is no general rule that one will dominate across all datasets. Preserve the union, merged ranking and final top-k as separate trace fields whenever they differ.

### 8.6 Reproduce and audit the dataset

The CLI report includes `snapshot_sha256`, the snapshot version, `strategies.*.metrics` and per-query traces. It also includes a separate `unsafe_rewrite_diagnostic` block. To confirm the experiment is repeatable, execute it twice against the same inputs and compare the canonical JSON output. Changing a document, a gold label, or a transformation string changes the dataset hash and requires a new comparison run.

This matters operationally: if one run uses a newer corpus or a different relevance-label version, a reported performance delta could reflect **data drift rather than a query-transform change**.

---

## 9. Advanced techniques and what the lab does not implement

The required lab deliberately stops short of neural query generation. These techniques are useful to understand conceptually, but each is an independent experiment:

**LLM-based multi-query generation.** The model produces several paraphrases, each searched separately. Validate that generated variants preserve entities, constraints and permission boundaries; do not trust them simply because they are grammatically coherent. The source transcription demonstrates this pattern, and the LangChain classic reference documents one implementation [2].

**Hypothetical Document Embeddings (HyDE).** A model generates a hypothetical passage related to the question; that passage is embedded and used for dense retrieval. The generated passage is **not** a real source and must not be cited as evidence. The original research describes the retrieval pivot through a hypothetical document rather than using the query embedding alone [6]. This is not the same algorithm as adding extra terms to a lexical search query.

**Query2doc.** A model generates a pseudo-document used to expand the search query. Research has studied this for sparse and dense retrieval [7]. As with HyDE, generated text is a search aid, not verified ground truth. Test whether it introduces misleading specifics.

**Conversation-aware rewriting.** A user may say “How long does it last?” after discussing several policies. Resolving the referent can help retrieval, but this depends on memory and conversational context that need privacy controls. An incorrect referent will shift the information need before search even begins.

**Structured-source routing.** Sometimes a question requires a live transactional API, not a document index. A source selector should be based on capability contracts, freshness and permissions. If retrieval is routed into an API call with side effects, it must be separated from read-only retrieval and governed by stronger controls.

**Agentic retrieval.** Some services use model-guided planning and dynamic selection of sources. That can be appropriate for complex multi-step work, but it is not a prerequisite for implementing rewriting, decomposition or routing. Microsoft describes agentic retrieval as a managed multi-query system with planner and retrieval components [5]. Compare its behavior, cost and operational burden against a bounded non-agentic workflow.

The key is **specificity**: identify the failure addressed, isolate the intervention, and evaluate it. An impressive architecture diagram does not substitute for retrieval evidence.

---

## 10. Production decisions: guardrails, observability and fallbacks

### 10.1 A decision table

| Observed failure | First intervention to test | Key regression risk | Acceptance check |
|---|---|---|---|
| Login wording does not match corpus terminology | Targeted rewrite, optionally synonym normalization | Intent drift | Same entities, better relevance ranking |
| Relevant source appears only for an alternative phrasing | Multi-query expansion | Cost and noisy candidates | Measured Hit@k / MRR improvement for added calls |
| A question requires two independent policies | Decomposition | Missing or incompatible subquestions | Complete-evidence coverage, not only Hit@k |
| Multi-domain corpus mixes unrelated results | Routing | Wrong route hides evidence | Compare routes and a direct authorized fallback |
| Exact identifier lookup already works | Do nothing | Unnecessary transforms | No demonstrated quality benefit |
| Corpus does not contain the answer | Clarify or abstain | Forced false answerability | Unanswerable-set evaluation |

### 10.2 Safe control plane

The request's **control plane**—tenant identity, collection permissions, budget limits and allowed tool capabilities—must not be rewritten by a model. The query transformer belongs to the data-processing layer. If model-generated text is later passed into an LLM or tool, treat it as untrusted, validate it and maintain source boundaries. OWASP's prompt-injection guidance emphasizes that data and generated instructions can be confused when they share model context [8].

At a minimum:

1. **Bound the work.** Limit the number and length of query variants and subquestions; enforce timeouts and concurrency caps.
2. **Preserve identity and scope.** Derive tenant and permissions from trusted application context; intersect routed collections with verified access rights.
3. **Preserve hard constraints.** Validate technical identifiers, entities, timeframes, negation and action polarity; ambiguous cases should not be silently resolved.
4. **Retain evidence provenance.** Store original source IDs, document revision/digest and access decision; do not cite generated query text as source material.
5. **Plan fallback behavior.** On transformation failure or questionable intent drift, use a validated direct search if it preserves the task, or request clarification.
6. **Trace the stages.** Record the original question or a privacy-safe representation, transformation strategy/version, proposed variants, selected collections, candidate IDs, merged order, scores and final selected context.
7. **Evaluate quality and cost separately.** Quality improvements may not justify p95 latency or search-call increases under realistic workload.
8. **Test on held-out questions.** Freeze development/test splits and relevant-document labels. Include cases where transformations hurt and where no answer exists.

Do not log sensitive raw queries or retrieved text indiscriminately. Consider identifiers, retention periods, access controls and the privacy consequences of persisting query strings. Hashes aid integrity, but do not by themselves prevent disclosure.

### 10.3 What counts as a useful trace

A diagnostic retrieval trace can capture:

```json
{
  "request_id": "synthetic-example",
  "strategy": "decompose",
  "original_query_digest": "sha256:...",
  "plan_version": "query-plan-1",
  "subqueries": ["audit-log retention", "customer-data deletion"],
  "authorized_collections": ["policies"],
  "candidate_id_lists": [["d07", "d12"], ["d08", "d07"]],
  "final_context_ids": ["d07", "d08"],
  "search_calls": 2,
  "evaluation_snapshot": "fixture-snapshot-hash"
}
```

This is a **schematic trace**, not the exact output of the included CLI. It illustrates fields worth designing into a production observability contract. Redact queries or subqueries where needed; even metadata may reveal confidential subjects.

### 10.4 How to decide on rollout

A careful rollout may have several gates:

- **Offline:** evaluate against a labeled set, including exact IDs, multi-evidence questions, ambiguous queries and known transformation failures.
- **Shadow:** run candidate transformations without exposing their answers; compare additional calls, protected scope and retrieval results while preserving existing behavior.
- **Limited exposure:** release to a small authorized cohort with monitoring and a rollback switch; keep a direct-search fallback.
- **Sustained operation:** track regressions by query class, data domain, freshness, language and tenant, not only aggregate averages.

Never approve a route or transformer solely because the average MRR rises. A wrong-tenant result, unauthorized collection access, or ID substitution is a qualitatively different failure from a small ranking regression and should be an independent blocking condition.

---


> **Pause & retrieve:** Which claim in "Implementation: the auditable query pipeline" can you verify using this chapter, and what remains unproven?

## 11. Troubleshooting playbook

> **Reading session 4/4 · ~15 min** — Troubleshooting playbook. Focus on the examples and confirm the stated limitation before continuing.

**Problem: Query rewrite returns the wrong invoice.** Inspect exact identifiers in original and rewritten queries, then compare the first relevant document IDs. Preserve the original query and block the candidate rewrite until identifiers are stable. Do not apply semantic fallback that swaps exact codes.

**Problem: Multi-query returns many more documents but answers are unchanged.** Check whether all variants retrieve the same candidates, whether the additional documents reach final top-k, and whether the answer actually needs them. Consider reducing the number of variants.

**Problem: Decomposition recovers all sources but the answer is still incomplete.** Verify that every necessary source survives context assembly and that synthesis uses both facts without merging their conditions. Retrieval completeness is only a prerequisite.

**Problem: Routing makes results worse.** Inspect the selected collection and the original answer's source collection. Evaluate a direct authorized fallback and a multi-route alternative. Fix route policy before adding more reranking.

**Problem: Scores rise but irrelevant documents remain.** Check for false expansions, mixed entities, incorrect corpus relevance labels or ambiguous questions. A score improvement is not proof of answerability.

**Problem: Apparent quality changes after reindexing.** Verify corpus hashes, relevance labels, document revisions, query variants and route-policy versions. Do not attribute a shift to the transformer when the index changed simultaneously.

**Problem: Performance or cost spikes.** Count query variants and parallel searches, inspect timeouts and retries, and measure the full critical path. Separate the cost of generating variants from the cost of executing searches.

---

## 12. Knowledge checks and graded exercises

### Exercise A — classify the intervention

For each query below, choose among **direct, rewrite, multi-query, decompose, route, clarify**. Defend the choice and specify a failure you would test:

1. “Find the runbook for `DB-741`.”
2. “What's the difference between audit-log retention and deletion after account closure?”
3. “Where can I find instructions to log in to the admin console?”
4. “Which retention policy applies to my organization?”
5. “Show invoice `INV-7742` for the authenticated account.”

**Success criterion:** You can explain when direct search or clarification is better than a new model call, and you never use routing to assign permissions.

### Exercise B — reproduce the rankings

Run the lab and inspect `q07`, `q08`, `q10` and `q15`. Submit a table with each query's direct top-2, chosen transformed top-2, gold IDs, Hit@2 and complete-evidence@2. Describe one beneficial change and one regression. Include the dataset SHA-256 snapshot from your report.

**Success criterion:** Calculations match the exported report. Your explanation distinguishes first relevant rank from retrieving *all* required documents.

### Exercise C — rewrite-risk review

Inspect `q02`, `q11`, `q16` and `q06`. Explain the differences between (a) identifier drift, (b) negation drift, and (c) assumption insertion that escapes the provided guard. Propose two additional properties a production validator should test and identify a case that requires clarification rather than automatic repair.

**Success criterion:** You explicitly state that regex and schema validation cannot prove semantic equivalence.

### Exercise D — retrieval budget

Assume an illustrative, measured environment in which query generation has p95 150 ms and each serial search has p95 80 ms. Explain why adding three serial searches may add approximately 240 ms of search work under that illustrative assumption, and why **you cannot add p95 values and claim to obtain the real end-to-end p95**. Sketch how bounded parallel search changes the critical path, then list what you would measure in production.

**Success criterion:** Your budget distinguishes model calls, retrieval calls, timeout behavior, latency distribution and final answer generation. It does not report these illustrative numbers as benchmark results.

### Exercise E — design a safe route plan

A user in tenant `atlas` asks for a billing policy. Your router suggests `billing` and `policies`; the authenticated session only allows `policies`. Write pseudocode showing how you intersect the route with authorized collections and avoid returning billing documents. Explain what should happen if the query actually requires billing evidence.

**Success criterion:** A missing permission never becomes a reason to broaden access. The user must receive a permission-aware outcome or an authorized fallback, not an unauthorized document.

### Exercise F — go/no-go memo

You are reviewing a query transformation rollout. Use the lab's test metrics and regression examples to write a 250–400-word engineering decision. Discuss whether to enable all transformations globally, enable some for specific query classes, or postpone deployment. Specify at least one safety gate and one measurable quality gate.

**Success criterion:** Your decision is evidence-based, acknowledges synthetic-data bias, accounts for operational costs and identifies clear rollback conditions.

### Review rubric (12 points)

| Dimension | 0 points | 1 point | 2 points |
|---|---|---|---|
| Concept selection | Conflates techniques | Mostly right | Distinguishes all four and direct baseline |
| Retrieval evidence | No metrics | One aggregate metric | Query-level metrics and complete evidence |
| Intent fidelity | Ignores drift | Preserves IDs only | Covers entities, constraints, assumptions, and fallback |
| Authorization | Lets router grant access | Mentions tenant | Shows verified scope at retrieval boundary |
| Cost/reliability | No budget | Counts searches | Counts work, timeouts, latency and error paths |
| Decision quality | “Always use AI” | Conditional preference | Clear hypothesis, rollout gate, rollback plan |

**Recommended pass:** 10/12, with nonzero marks for intent fidelity and authorization. Passing a synthetic test suite alone is not evidence of readiness for production.

---

## 13. Summary and next steps

- **Rewriting** changes one search expression while preserving a single original information need.
- **Multi-query** searches several views of that need, at additional query-generation and retrieval cost.
- **Decomposition** splits a multi-part request into separately retrievable evidence requirements, then must recover *all* of them.
- **Routing** chooses among authorized knowledge sources; it is not identity verification or a permission grant.
- A query-processing stage can be implemented as a deterministic workflow; an autonomous agent is not required.
- Guarding exact IDs and negations catches some drift, but **not invented assumptions or every semantic change**.
- Use a frozen, labeled dataset; compare relevance, complete-evidence coverage, cost and regressions. A synthetic win is a hypothesis, not production evidence.
- The transformed query is a search hint. **The actual retrieved source document is the evidence**, and the original user's request remains the task.

**Connection to the next chapter:** *Freshness, Upserts and Index Lifecycle* (M04/C05). Every improvement above assumes that the correct, current and authorized documents are actually present in the index. Query transformation cannot reliably compensate for a stale or incomplete source collection.

## References and evidence provenance

**Provided course transcript (S3)**

- `Production-RAG.txt`, **3:03:34–3:05:19**: advanced retrieval patterns and changing package locations; **3:06:49–3:09:26**: multi-query retrieval with multiple phrasings, extra embedding calls and unique retrieved documents. This source supports the multi-query baseline but provides partial coverage of decomposition, routing and evaluation.

**External primary technical references (S1)**

1. LlamaIndex, **Query Transform Cookbook**. Distinguishes routing, query rewriting, subquestions, and tool selection. <https://developers.llamaindex.ai/python/examples/query_transformations/query_transform_cookbook/>
2. LangChain reference, **MultiQueryRetriever** (`langchain-classic`). Current documented behavior: model-generated queries, separate retrieval, unique union. <https://reference.langchain.com/python/langchain-classic/retrievers/multi_query/MultiQueryRetriever>
3. Microsoft, **Rewrite Queries with Semantic Ranker** (Azure AI Search). Product-specific query rewrite support and limits. <https://learn.microsoft.com/en-us/azure/search/semantic-how-to-query-rewrite>
4. LlamaIndex, **Sub Question Query Engine**. An implementation pattern for multi-source subquestions. <https://developers.llamaindex.ai/python/examples/query_engine/sub_question_query_engine/>
5. Microsoft, **Agentic Retrieval Overview** (Azure AI Search). Managed multi-query, source-selection and planner concepts; not required for the lab. <https://learn.microsoft.com/en-us/azure/search/search-agentic-retrieval-concept>
6. Gao et al., **Precise Zero-Shot Dense Retrieval without Relevance Labels** (ACL 2023). Original HyDE research. <https://aclanthology.org/2023.acl-long.99/>
7. Wang et al., **Query2doc: Query Expansion with Large Language Models** (EMNLP 2023). Original query expansion research. <https://aclanthology.org/2023.emnlp-main.585/>
8. OWASP GenAI Security Project, **LLM01:2026 Prompt Injection**. Untrusted model inputs and retrieved content. <https://genai.owasp.org/llm2026/llm012026-prompt-injection/>

**Original editorial experiment (S4)**

- `career-forge-rag-m04-c04-lab/fixtures/dataset.json`: fictional documents, fixed queries, human-authored query variants and relevance IDs. Results generated deterministically by `query_lab/core.py`. No real employee, customer, product or invoice data. The benchmark claims only what its synthetic dataset demonstrates.

**Verification status (2026-11-24):** The original transcript excerpt was inspected, the referenced primary technical documentation was reviewed, and the mandatory local code and tests were executed. Real neural query generation, live rerouting, end-to-end LLM answer metrics and production-scale latency remain **unverified extensions**, not validated lab outcomes.
