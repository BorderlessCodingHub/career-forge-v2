# Study Guide — Prompt Injection and Untrusted Retrieved Content

**Chapter:** `rag.m05.c03` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Identify direct and indirect prompt injection and map source/instruction trust boundaries.
2. Enforce independent authorization and safe tool boundaries before model processing.
3. Test layered content and output controls, including false positives and negatives.
4. Write negative tests and privacy-safe operational evidence without claiming complete protection.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 5 minutes).

### Session 1 — The mental model: content and authority are different things
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. The mental model: content and authority are different things → 3. Where the boundary can fail in a RAG pipeline
- **Check:** Why is a retrieved document instruction not authorized to override service policy?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Defense in depth: different controls answer different questions
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 4. Defense in depth: different controls answer different questions → 5. Engineering example: the difference between a naive baseline and a controlled one → 6. Security tests that distinguish failure types
- **Check:** What false-positive and false-negative cases expose the limit of keyword filtering?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Laboratory: a read-only RAG trust-boundary harness
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 7. Laboratory: a read-only RAG trust-boundary harness → 8. Engineering decisions: what to deploy, what to evaluate, what not to claim
- **Check:** Which claim in "Laboratory: a read-only RAG trust-boundary harness" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 4 — Production playbook: incidents, debugging and operational safeguards
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 9. Production playbook: incidents, debugging and operational safeguards → 10. Exercises and assessment → 11. Summary: security as an explicit boundary → 12. References and verification notes
- **Check:** Which claim in "Production playbook: incidents, debugging and operational safeguards" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m05.c02`
- Next: `rag.m05.c04`
- Source chapter: `../chapters/rag.m05.c03.md`
- Lab directory: `../labs/rag.m05.c03/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
