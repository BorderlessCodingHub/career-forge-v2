# Study Guide — Query Rewriting, Decomposition and Routing

**Chapter:** `rag.m04.c04` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Distinguish query rewriting, multi-query, decomposition, and routing by mechanism and risk.
2. Build auditable, authorized transformations preserving identifiers, negation, and user intent.
3. Compare ranking, multi-evidence coverage, overhead, and regressions on fixed cases.
4. Specify fallbacks for semantic drift, incorrect routing, and other failures.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 5 minutes).

### Session 1 — Query quality and retrieval quality are not the same problem
- **Estimated:** 17 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Query quality and retrieval quality are not the same problem → 3. Query rewriting: a single search expression, changed → 4. Multi-query expansion: several views of the same need → 5. Query decomposition: several information needs, not just synonyms
- **Check:** Which identifiers or negations must survive rewriting?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Routing: select a collection or tool, not an authorization level
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Routing: select a collection or tool, not an authorization level → 7. An experiment that exposes both gains and regressions
- **Check:** When would decomposition add searches without improving evidence coverage?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Implementation: the auditable query pipeline
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 8. Implementation: the auditable query pipeline → 9. Advanced techniques and what the lab does not implement → 10. Production decisions: guardrails, observability and fallbacks
- **Check:** Which claim in "Implementation: the auditable query pipeline" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 4 — Troubleshooting playbook
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 11. Troubleshooting playbook → 12. Knowledge checks and graded exercises → 13. Summary and next steps → References and evidence provenance
- **Check:** Which claim in "Troubleshooting playbook" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m04.c03`
- Next: `rag.m04.c05`
- Source chapter: `../chapters/rag.m04.c04.md`
- Lab directory: `../labs/rag.m04.c04/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
