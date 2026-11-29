# Study Guide — Document Ingestion, Parsing and Provenance

**Chapter:** `rag.m01.c03` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Distinguish acquisition, parsing, normalization, provenance, and publication responsibilities.
2. Build extracted records with stable identity, hashes, precise locators, and auditable failures.
3. Detect missing or damaged extraction without inventing source content.
4. Defend safe publication, access controls, and operational trade-offs for ingestion.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — Why document ingestion is an engineering discipline
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 1. Why document ingestion is an engineering discipline → 2. A practical ingestion contract
- **Check:** What provenance survives conversion of an HTML page to extracted text?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Parsing choices and their limits
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 3. Parsing choices and their limits → 4. Normalization without rewriting the source → 5. Walk through the laboratory
- **Check:** What should the pipeline do when a PDF page has no extractable text?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Engineering decisions: choosing an ingestion strategy
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Engineering decisions: choosing an ingestion strategy → 7. Production considerations → 8. Knowledge check → 9. Summary and next steps → 10. Sources and further reading
- **Check:** Which claim in "Engineering decisions: choosing an ingestion strategy" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m01.c02`
- Next: `rag.m01.c04`
- Source chapter: `../chapters/rag.m01.c03.md`
- Lab directory: `../labs/rag.m01.c03/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
