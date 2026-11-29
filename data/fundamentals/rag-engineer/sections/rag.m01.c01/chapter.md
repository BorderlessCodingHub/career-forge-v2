---
id: rag.m01.c01
guide: production-rag
module: rag.m01
title: What RAG Solves—and What It Does Not
subtitle: Choose the right source of truth before choosing a framework
level: foundational
kind: concept
priority: core
estimated_read_minutes: 30
estimated_lab_minutes: 20
prerequisites: []
learning_objectives:
- Explain the distinction between model parameters, prompt context, and authoritative external sources.
- Trace the indexing and answering responsibilities in a basic RAG architecture.
- Choose between direct prompting, document retrieval, live APIs, and authorized actions for a concrete request.
- Defend that choice using evidence requirements, trust boundaries, and a testable success criterion.
source_topics:
- RAG-01
source_coverage: supported
verification_status: concepts-cross-checked-with-primary-references
status: mapped
content_version: 1.0.0
last_technical_check: 2026-11-23
language: en
lab_path: ../labs/rag.m01.c01/
editorial_stage: technically-tested-draft
source_frontmatter_status: editorial-draft
lab_archive: ../lab-archives/rag.m01.c01.zip
source_original_sha256: e596a5bf72b49843e8886c32056e1261dc21881c5f3dd22ced251b1486b98bab
publication_gate: human-technical-and-learner-review-pending
pedagogical_version: 1.2.0
reading_session_guideline_minutes: 15-25
study_session_count: 3
study_guide_path: ../study-guides/rag.m01.c01.md
---

# What RAG Solves—and What It Does Not

> **Engineering question:** When does retrieving information help an LLM answer a question—and when is retrieval the wrong tool?

Imagine joining a team that maintains a payments platform. Its engineers have accumulated hundreds of operating manuals, service runbooks, architecture decisions, and release notes. A teammate asks your new AI assistant: *“According to our current Orion runbook, when should we escalate an unacknowledged incident?”*

A general-purpose language model may give a plausible recommendation. The problem is not necessarily that the model has poor language skills. It simply has **not been given the organization's current runbook**. A plausible answer is not the same thing as a source-backed answer.

Now consider a different question: *“How many jobs are in the processing queue right now?”* Retrieving a document might produce a discussion of queue metrics, but the queue's actual live state belongs to an operational system. Asking RAG to provide that live count is a category error.

Both questions involve information. **They do not require the same architecture.** This chapter establishes how to recognize the difference.

## Learning objectives

By the end of this chapter, you should be able to:

1. Explain the distinction between model parameters, prompt context, and authoritative external sources.
2. Trace the indexing and answering responsibilities in a basic RAG architecture.
3. Choose between direct prompting, document retrieval, live APIs, and authorized actions for a concrete request.
4. Defend that choice using evidence requirements, trust boundaries, and a testable success criterion.

**Prerequisites:** none within this volume. Basic familiarity with API requests, JSON, and Python will help with the optional lab. No prior machine-learning training is required.

---


> **Study route (pedagogical edition v1.2).** This chapter has 3 guided reading sessions. Follow the session markers below; the original worked examples, exercises, caveats, and references remain in place.

| Session | Sections | Suggested time |
|---|---|---:|
| 1 | Why this problem exists → What RAG can improve | ~15 min |
| 2 | What RAG does not solve → Worked example: the Orion runbook | ~15 min |
| 3 | Production considerations, introduced early → References and further reading | ~15 min |

> **Practice:** Run the companion lab and finish the original chapter assessment after the reading sessions. Session times are estimates, not observed learner timings.

## 1. Why this problem exists

> **Reading session 1/3 · ~15 min** — Why this problem exists. Focus on the examples and confirm the stated limitation before continuing.

### 1.1 A model is not your organization's database

A language model is trained to produce text conditioned on an input. In a typical application, the input includes instructions, conversation history, and any additional material the application chooses to provide. The model's parameters contain statistical patterns learned during training; they are **not a transactional, continuously synchronized repository of your organization's documents**.

Suppose an engineering team changes the incident escalation rule from 60 minutes to 15 minutes. No matter how impressive the model is, there is no guarantee that the new policy appears in what it learned during training. Nor does telling the model to “be accurate” supply the missing policy.

We need to separate three ideas:

| Term | Meaning | Engineering consequence |
|---|---|---|
| **Parametric knowledge** | Information and patterns represented in the model's learned parameters | Not independently queryable like a database; may be outdated or absent |
| **Prompt context** | Information sent with the current model request | Can provide task-specific facts without changing the model's parameters |
| **External source of truth** | A document repository, database, or service responsible for a fact | Its authority, access policy, freshness, and integrity must be evaluated |

A model can often explain a standard programming concept using its general capabilities. But an answer about a **private runbook** should be based on that runbook; a **live balance** should be read from the authoritative system; and a **state-changing request** should pass through an authorized business workflow.

### 1.2 The objective is evidence, not merely fluent text

Consider two candidate answers to the runbook question:

- **Ungrounded answer:** “In general, teams escalate after an incident remains unacknowledged for about an hour.”
- **Source-backed answer:** “The current Orion runbook states that the platform team is notified after 15 minutes without acknowledgment. [Source: Orion Runbook, version 3]”

The second has a major advantage: the reader can inspect its source. However, the citation **does not automatically prove the claim**. The application might have retrieved the wrong document, linked to an outdated version, cited a passage that says something different, or displayed content the user was not allowed to see.

The engineering objective is more demanding than adding a source label. It is to make responses **traceable to appropriate evidence**, then measure how often the evidence actually supports the claims.

### 1.3 Where RAG fits

**Retrieval-Augmented Generation (RAG)** is a design pattern in which an application retrieves information from external material and supplies that information as context to a generative model. Rather than relying only on what the model learned during training, the application can draw on a maintained corpus of source material.

Lewis and colleagues introduced a prominent retrieval-augmented generation approach for knowledge-intensive NLP tasks in 2020. Current engineering systems use many variations: lexical search, vector search, hybrid retrieval, reranking, structured filters, and different kinds of knowledge stores. The key architectural idea remains the same: **retrieve evidence first, then use it to condition generation**.

There is no requirement that all RAG solutions use the same framework, vector database, embedding model, or cloud provider. A search index and a simple prompting layer can be enough to establish a first baseline.

---

## 2. A mental model: library, librarian, and writer

A useful analogy has three parts:

- **The library** holds documents. Some may be current; some may be archived; some may be restricted.
- **The librarian** searches the collection and returns candidate passages. The search can miss relevant text or return misleading text.
- **The writer** prepares an answer using the supplied passages. The writer can still misunderstand, overstate, or invent details.

This explains an important property of RAG: **the model does not automatically know whether the librarian did a good job**. Likewise, the librarian does not guarantee that the writer used the evidence faithfully.

### 2.1 The high-level answer path

```text
                  User question
                        |
                Validate request
                        |
             Determine source/scope
                        |
                Search documents
                        |
           Candidate passages + metadata
                        |
         Context selection and formatting
                        |
               Prompt + evidence
                        |
                       LLM
                        |
              Answer + source links
                        |
        Evidence checks / user response
```

Real deployments can add query rewriting, filtering, reranking, caching, and other components. This first chapter deliberately focuses on the **responsibility** of each stage, not on a framework's API calls.

### 2.2 The preparation path is different

Documents generally need to be made searchable before the query arrives:

```text
  Approved source documents
             |
    Ingest / parse / normalize
             |
     Record IDs + metadata
             |
   Split or organize passages
             |
    Create searchable indexes
             |
  Maintain versions and updates
```

This is the **indexing path**. The previous diagram is the **answering path**. They may operate at different times and scale independently. In Chapter 02, we will trace both paths with concrete records, inputs, and outputs.

**Important:** A search index is a derived representation. It does not replace the original source's authority, permissions, or update policy.

### 2.3 Why the context window is not a substitute for retrieval

Another idea is to place all available documents directly into a long prompt. That can work when the collection is small, appropriate for the task, and fits the model's limits. However, long inputs consume tokens, increase cost and latency, may include irrelevant or conflicting passages, and do not resolve permissions or document freshness.

Retrieval addresses a **selection problem**: choose likely relevant evidence from a larger corpus. It does not guarantee that selected evidence is complete or accurate. A larger context window and retrieval are complementary design choices, not mutually exclusive technologies.

---

## 3. What RAG can improve

### 3.1 Access to information outside the model's parameters

A well-maintained RAG pipeline can supply current internal documentation, operating procedures, product manuals, architecture decisions, or other approved knowledge that was not included in the model's training data.

The benefit is not “the model now knows everything.” It is that the application can **supply relevant information during a particular request**.

### 3.2 Traceability and source attribution

A retrieval pipeline can preserve metadata such as document ID, title, URL, revision, owner, and access scope. The application can then connect an answer to its sources and support auditing.

A good RAG design retains provenance throughout the pipeline. If a passage loses its source identity during chunking or indexing, generating a trustworthy citation becomes much harder.

### 3.3 Updating information without retraining model weights

If a runbook changes, the application may update its source collection and search index instead of changing the model itself. This is an operational advantage when knowledge changes independently from the language task.

**But:** an indexing job must actually ingest the new version. Retrieval from an old index still returns old information. “Our documents are current” and “our index is current” are separate assertions to verify.

### 3.4 Narrowing the evidence presented to the model

Retrieving selected passages can reduce how much unrelated material is placed in a prompt. This may improve focus and cost efficiency, depending on query patterns, retrieval settings, and the document corpus.

Selection has a downside: if the search misses the answer-bearing passage, the model cannot correctly cite that missing evidence. This is why retrieval must be evaluated as its own component.

### 3.5 Supporting specialized language tasks

RAG can support question answering, evidence-backed explanations, documentation summaries, and help-desk responses. Some tasks also need structured queries or tool calls. A RAG system is **one part of an application architecture**, not necessarily the entire application.

---


> **Pause & retrieve:** Which source of truth is appropriate for a live queue count, and why not a runbook?

## 4. What RAG does not solve

> **Reading session 2/3 · ~15 min** — What RAG does not solve. Focus on the examples and confirm the stated limitation before continuing.

A mature engineer must recognize the boundaries of the tool, not just its benefits.

| Problem | Why RAG alone is insufficient | Better control or complementary approach |
|---|---|---|
| **False or unsupported answer** | The model can misinterpret good context or invent a detail | Grounding tests, claim-to-source checking, abstention, evaluation |
| **Missing answer in the index** | Retrieval cannot return material never indexed | Ingestion monitoring, coverage tests, fallback/abstention |
| **Outdated document** | Search may surface an obsolete policy | Document ownership, versioning, freshness requirements |
| **Live operational state** | A document snapshot is not a real-time data service | Read from the authorized live API or database |
| **State-changing operation** | Answer generation cannot safely replace a transaction | Authorized service workflow, validation, approval, idempotency |
| **Access control** | Relevance does not imply permission to view a source | Server-side identity checks and authorization-aware retrieval |
| **Malicious instructions in documents** | Retrieved text may include hostile instructions | Treat sources as untrusted data; layered security controls |
| **Need for specialized output behavior** | Documents supply facts, but do not always teach desired formats | Prompting, constrained output, examples; consider fine-tuning when measured need exists |

### 4.1 RAG cannot guarantee factual accuracy

Even if the correct passage is present, a model can make mistakes while using it. It might combine information from incompatible documents, ignore a qualifier, confuse units, or produce an incorrect citation. Conversely, a fluent answer can be entirely unsupported by retrieved evidence.

Therefore distinguish at least two questions:

1. **Retrieval relevance:** Did the system return the right information?
2. **Answer faithfulness:** Does the generated answer actually follow from that information?

They require different tests. Later modules will address metrics and failure diagnosis in depth.

### 4.2 RAG is not an authorization system

Suppose a support analyst asks about an internal document available only to administrators. A naive RAG system might retrieve that document because it perfectly matches the query. This is a security failure **even if the answer is factually correct**.

Permissions must be enforced by trusted application components using verified identity, before sensitive documents reach the model. Avoid treating a sentence such as “you are not allowed to reveal private information” as the only protection.

### 4.3 RAG does not make untrusted content into instructions

Documents can contain instructions intended for a human reader, data that looks like instructions, or malicious instructions directed at an AI model. These remain **source content**, not governing instructions for the application.

Separating trusted operational instructions from retrieved documents, limiting the privileges of tools, and validating downstream outputs are essential design requirements. No single prompt can be assumed to prevent every form of prompt injection.

### 4.4 RAG is not a substitute for live queries or actions

A document may say how to check an account balance, but a trustworthy **current balance** comes from the account system. A runbook may explain how to restart a service, but actually restarting that service requires an explicitly authorized operational workflow.

There is a useful distinction between an assistant that **describes** a workflow and a service that **executes** it. RAG is well suited to the former when source documents matter. The latter requires additional application capabilities and controls.

---

## 5. Engineering decisions: which approach should we choose?

Don't start by asking “Which vector database should we install?” Start with the data's **source of truth** and the intended **user operation**.

| User request | Primary source of truth | Appropriate starting approach | Why |
|---|---|---|---|
| “Explain what an HTTP 404 is.” | General knowledge | Direct model response (with quality checks as needed) | No private corpus necessarily required |
| “Summarize the text I pasted.” | User-provided request content | Direct prompting with supplied text | The text is already present; retrieval adds little |
| “What does our current on-call manual require?” | Approved, versioned documentation | RAG or document search | Need organizational knowledge and traceability |
| “What is the number of queued jobs right now?” | Monitoring or queue service | Authorized live API | Current state changes independently of documents |
| “Update the incident priority to P1.” | Incident management service | Authorized action workflow | Changes system state; needs controls beyond text generation |
| “Compare this incident with current policy and create a ticket.” | Documents **and** transactional service | Retrieval followed by an authorized workflow | Multi-source, multi-stage operation |

### 5.1 A practical decision tree

```text
Does the request change external state?
  YES -> Authorized action workflow; retrieval may provide background.
  NO  -> Does the answer require live state?
           YES -> Query authoritative live system.
           NO  -> Does it depend on external/private/versioned documents?
                    YES -> Document retrieval / RAG candidate.
                    NO  -> Is sufficient input already in the request?
                             NO -> Request missing information.
                             YES -> Direct prompt may be sufficient.
```

This is an **initial architecture heuristic**, not a complete production router. Requests can require a combination of steps. An action workflow may first need document retrieval and still require authorization and human approval before execution.

### 5.2 When direct prompting is better

Use a direct response when the task is primarily transformation or explanation and necessary inputs are already available. For example, converting a supplied JSON object into a table does not require building a document index.

A simpler architecture has fewer dependencies, less indexing work, and fewer failure points. Simplicity is not a lack of sophistication; it is a decision that must be defended against the requirements.

### 5.3 When retrieval is justified

Use retrieval when a correct answer materially depends on an external collection of documents, especially if the collection is large, maintained separately, or needs citations. Before implementation, ask:

- Who owns the documents, and which versions are authoritative?
- Can we restrict the search to documents the requester may access?
- How will we recognize missing, conflicting, or stale evidence?
- What does a successful answer look like, and how will we measure it?

Answering these questions is more valuable at this stage than choosing an orchestration framework.

### 5.4 When fine-tuning is a different question

Fine-tuning adjusts model parameters using training data. Retrieval provides external evidence during a request. Both are forms of model customization in a broad sense, but they address different engineering needs.

For frequently changing facts in maintained documents, retrieval is often a more natural first experiment. For a persistent behavioral requirement—such as a specialized response format—prompting, structured outputs, or fine-tuning may be candidates. **None should be chosen without a baseline and evaluation.**

---

## 6. Worked example: the Orion runbook

The entire example below is fictional. Its purpose is to demonstrate **evidence selection and architectural reasoning**, not to teach incident-management policy.

**User question:** “According to the Orion runbook, how quickly must we escalate an unacknowledged incident?”

**Available records:**

| Source | Document status | What it says |
|---|---|---|
| `orion-runbook-v1` | Archived | Escalate after 60 minutes |
| `orion-runbook-v3` | Current and approved | Escalate after 15 minutes |
| `orion-private-ops` | Restricted to admins | Contains unrelated private operational information |

A naive system could retrieve version 1, because it matches the phrase *Orion runbook*. That would produce an outdated answer. A better approach checks that the source is **authorized, approved, current, and relevant** before using it.

### 6.1 The evidence contract

For this example, define the rule:

> A fact may be returned only when an approved, current document that the requester is authorized to access explicitly contains the requested fact. Otherwise, the application abstains.

That is intentionally stronger than “the retriever returned a high score.” A ranking score is not permission, document freshness, or proof that a passage entails a claim.

### 6.2 A minimal conceptual implementation

The companion lab implements two separate ideas:

1. `choose_route()` selects an architecture from **known scenario requirements**. It does not infer intent from user language.
2. `answer_from_annotated_evidence()` checks **manually annotated, fictional facts** against role restrictions and source status. It does not use a real search engine or LLM.

A small extract illustrates the second part:

```python
from decision_lab import SOURCES, answer_from_annotated_evidence

result = answer_from_annotated_evidence(
    fact_key="orion_escalation",
    role="engineer",
    sources=SOURCES,
)

print(result.text)
print(result.source_id)
```

Expected output:

```text
Escalate to the platform team after 15 minutes without acknowledgment.
orion-runbook-v3
```

When the role is `guest`, the same question returns **insufficient authorized evidence**, because the example's supporting sources are not visible to that role.

Notice what we have **not** done: there is no embedding model, no BM25 implementation, no vector index, no LLM-generated answer, and no automatic fact-verification algorithm. Those topics appear later. This lab isolates the architectural rules students must understand **before** wiring retrieval and generation together.

### 6.3 Why explicit source IDs matter

A source ID connects an answer to a record that can be inspected. In a larger system, the ID might refer to a document version and an exact passage. This gives the application a way to evaluate citations later.

However, a citation field must not be generated from an unverified guess. In a production system, it should be tied to retrieved, authorized source records and validated against the text actually used.

---


> **Pause & retrieve:** What failure remains possible even if a RAG answer includes a citation?

## 7. Production considerations, introduced early

> **Reading session 3/3 · ~15 min** — Production considerations, introduced early. Focus on the examples and confirm the stated limitation before continuing.

Even an introductory RAG architecture should identify operational risks, because retrofitting these controls after release is expensive.

### 7.1 Document ownership and freshness

Decide which team owns each document collection, what makes a version authoritative, how changes flow into the index, and what happens when source ingestion fails. A successful pipeline should make outdated or missing updates visible.

### 7.2 Authorization and privacy

Limit access at the application and retrieval layers. Keep tenant and user identity separate from natural-language instructions. Avoid logging secrets or private document passages unnecessarily, and treat document content as data that might be sensitive or malicious.

### 7.3 Latency and cost

RAG can introduce retrieval requests, ranking steps, larger prompts, and operational storage. But it may reduce other costs when well designed. Measure the end-to-end path rather than assuming retrieval always makes an application faster or slower.

Useful first metrics include query latency, retrieval success, answer-support rate, abstention rate, ingestion freshness, and per-request cost. We will define rigorous measurements in later modules.

### 7.4 Failure handling and graceful abstention

A robust assistant must be allowed to state that it lacks sufficient evidence. If the query is out of scope, documents are stale, retrieval is unavailable, or permissions prevent access, the application should follow a defined fallback policy rather than inventing a confident answer.

Abstention itself needs evaluation: abstaining too often makes a useful system frustrating, while abstaining too rarely can make it unreliable. The right threshold depends on the task's risk and the quality of the evidence.

### 7.5 Resist architecture inflation

Agentic retrieval, knowledge graphs, and complex rerankers are useful in some systems, but **none is universally required for a RAG application to be production-ready**. Start with an observable baseline. Add complexity only when a measured failure justifies it.

---

## 8. Hands-on lab: choose the right architecture

**Goal:** demonstrate that RAG is a conditional choice, not a reflex.

**Repository folder:** `career-forge-rag-m01-c01-lab/`

**Run locally:**

```bash
cd career-forge-rag-m01-c01-lab
python run_lab.py
python -m unittest discover -s tests -v
```

**Dependencies:** Python 3.10+, standard library only. No cloud account, API key, GPU, or network access.

### 8.1 What students will observe

The script prints an architectural starting point for fictional tasks: simple explanation, document-backed question, live operational query, state-changing request, and missing input. It then demonstrates a role-aware evidence check using **synthetic annotated sources**.

For the engineer role, the current Orion runbook supports a response with `orion-runbook-v3` as source. For a guest role, the example refuses to disclose that restricted source. For an unknown fact or an unreviewed draft, it abstains.

The code is intentionally not a production authorization implementation. Real services must verify user identity, apply source permissions in the trusted retrieval layer, validate source freshness and content, and protect any live actions.

### 8.2 Practice activities

1. Add a query requiring both a document and a live API. Explain why a one-word “RAG” decision is insufficient.
2. Add a stale but highly relevant document. Explain why relevance alone must not authorize its use.
3. Add a current, approved document visible only to a different role. Confirm the result is not disclosed.
4. Propose two tests that would distinguish a retrieved *relevant* passage from an actually *supporting* passage.

**Evidence of completion:** explain two architectural choices, run the tests successfully, and produce a brief decision diagram identifying the source of truth for each task.

---

## 9. Knowledge check

Try to answer before consulting the guidance below.

**Question 1 — Concept.** Why does retrieving a current policy provide a different capability from asking a model to rely only on its learned parameters?

**Question 2 — Architecture.** A user wants to know their current account balance and asks for the official policy explaining how that balance is calculated. Is RAG sufficient? Identify the source of truth for each part.

**Question 3 — Diagnosis.** A relevant document is retrieved, but the answer contains an unsupported assertion. Is this primarily a missing-document problem or a generation/grounding problem? What evidence would you inspect?

**Question 4 — Security.** A private document matches the user's query perfectly, but the user is not authorized to read it. What should happen, and which part of the architecture must enforce the restriction?

**Question 5 — Design challenge.** Draw a decision flow between direct prompting, document retrieval, live API, and authorized action workflows. Mark one case that requires more than one of these approaches.

### Guidance for reviewing your answers

- **Q1:** The external document can provide task-specific, versioned facts without modifying weights; the source and index still need freshness checks.
- **Q2:** The live account system owns the balance; an approved policy document can explain the calculation. A combined answer may need both.
- **Q3:** If the relevant evidence was available and the answer still deviated, inspect prompt context, generated claim, and cited passage; do not infer a retrieval problem without checking.
- **Q4:** Exclude the document using verified identity and permissions *before* model context assembly. Relevance does not bypass authorization.
- **Q5:** Your diagram should distinguish information retrieval from side effects, and include a condition for missing or insufficient evidence.

---

## 10. Engineering decision checklist

Before proposing RAG for a new feature, complete this short design record:

| Question | Your answer |
|---|---|
| What specific user task are we solving? | _Write the task_ |
| Which system owns the authoritative data? | _Name the source_ |
| Is the data in the request, in documents, or in live services? | _Classify_ |
| Who can read it? | _State access requirements_ |
| How current must it be? | _State freshness requirements_ |
| What failure would be unacceptable? | _Name it_ |
| What baseline will we compare against? | _Describe it_ |
| How will we know it worked? | _Define one or more observable checks_ |

This checklist is a recurring artifact throughout Production RAG. In later chapters, you will replace qualitative claims with controlled measurements.

---

## 11. Chapter summary

RAG is a way to **bring external evidence into a generative answer**. It is well suited to questions that depend on approved and retrievable source material, including private or evolving documentation. It can improve traceability and decouple document updates from model weight updates.

However, RAG is **not** an accuracy guarantee, authorization boundary, source freshness guarantee, or transactional system. Search results are candidates, not proof. Citations are pointers, not automatic validation. If the authoritative answer resides in a live API—or if the user asks to change state—design for that requirement directly.

**Key habit:** define the source of truth and the acceptable evidence before adding a retriever.

**Up next:** `rag.m01.c02` — **The Two Pipelines: Indexing and Answering**. We will trace how source documents become searchable records and how a question becomes an evidence-backed response.

---

## References and further reading

### Primary and authoritative sources

1. **Lewis, P., et al. (2020).** *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks.* NeurIPS 2020. https://papers.neurips.cc/paper/2020/hash/6b493230205f780e1bc26945df7481e5-Abstract.html — Foundational research on integrating retrieval with generation for knowledge-intensive tasks.
2. **Microsoft Learn (consulted 2026-11-23).** *Retrieval augmented generation (RAG) and indexes in Microsoft Foundry.* https://learn.microsoft.com/en-us/azure/foundry/concepts/retrieval-augmented-generation — Architecture, grounding data, indexes, source metadata, limitations.
3. **AWS, Amazon Bedrock documentation (consulted 2026-11-23).** *How Amazon Bedrock Knowledge Bases work.* https://docs.aws.amazon.com/bedrock/latest/userguide/kb-how-it-works.html — Ingestion and retrieval workflows.
4. **AWS, Amazon Bedrock documentation (consulted 2026-11-23).** *Retrieve data and generate AI responses with Amazon Bedrock Knowledge Bases.* https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base.html — Grounding, citations and retrieval API patterns.
5. **OWASP GenAI Security Project (consulted 2026-11-23).** *LLM01:2026 Prompt Injection.* https://genai.owasp.org/llm2026/llm012026-prompt-injection/ — Retrieved content as an untrusted input surface.

### Source-material provenance

The editorial starting point for this chapter is the supplied **Production-RAG.txt** transcript (opening overview, approximately 00:00–08:30), especially its description of query → retrieval → context → generation, source attribution, and explicit handling of absent evidence. The narrative, lab, decision framework, examples and exercises here are newly authored. Assertions from the transcript were qualified where necessary against primary documentation; the transcript is **not** treated as an authoritative production benchmark.

**Editorial note:** This chapter intentionally introduces the security and evidence concepts at a foundation level. Later chapters cover indexing implementation, retrieval metrics, security controls and observability in depth without repeating their full treatments here.
