# Study Guide — Tracing, Latency, Token Usage and Cost

**Chapter:** `rag.m05.c02` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Design privacy-aware traces and spans across retrieval, context, generation, and validation.
2. Interpret stage timing and tail latency without overclaiming SLO conformance.
3. Account for reported tokens, cached tokens, missing usage, and versioned price assumptions.
4. Produce redacted telemetry and explain cost reconciliation and release checks.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 5 minutes).

### Session 1 — A mental model: logs, metrics, traces, and evaluation
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. A mental model: logs, metrics, traces, and evaluation → 3. Timing: one request, many clocks → 4. Token accounting: estimates, reported usage and unknowns
- **Check:** How should missing token usage appear in a cost report?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Cost calculations: price cards are assumptions
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 5. Cost calculations: price cards are assumptions → 6. Building the offline laboratory → 7. Upgrade path: actual OpenTelemetry Python spans → 8. Trace hygiene: observability without indiscriminate retention
- **Check:** Why do request p95 and average stage duration answer different questions?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Operational dashboards and alert contracts
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 9. Operational dashboards and alert contracts → 10. Engineering decisions and trade-offs → 11. Exercises → 12. Review questions and self-check → 13. Production checklist → 14. Source notes and reference map
- **Check:** Which claim in "Operational dashboards and alert contracts" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m05.c01`
- Next: `rag.m05.c03`
- Source chapter: `../chapters/rag.m05.c02.md`
- Lab directory: `../labs/rag.m05.c02/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
