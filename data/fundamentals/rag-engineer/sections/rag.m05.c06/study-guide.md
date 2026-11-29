# Study Guide — Capacity, Cost Controls and Release Readiness

**Chapter:** `rag.m05.c06` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Define release gates for quality, security, reliability, latency, budget, and rollback.
2. Form a capacity hypothesis and interpret load metrics and sample-size constraints.
3. Account for token spend, cache effects, and unknown usage without inventing zero costs.
4. Run a reproducible go/no-go decision and plan staged deployment with rollback.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — Source orientation: transcript, verification and editorial expansion
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Source orientation: transcript, verification and editorial expansion → 3. Define what “ready” means before testing → 4. Capacity: the workload matters more than a single RPS number → 5. Design real performance tests by their purpose
- **Check:** Why can strong p95 latency coexist with a NO_GO release?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Cost contracts: observe, calculate, forecast, constrain
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 6. Cost contracts: observe, calculate, forecast, constrain → 7. Release gates: formulate the decision as a contract → 8. Reproducing the companion lab → 9. From local evidence to a staged rollout
- **Check:** How should unknown provider cost change an automated release decision?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Why release metrics can lie
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 10. Why release metrics can lie → 11. A release artifact you can audit → 12. Engineering decision record: release candidate 6 → 13. Exercises and assessment → 14. Knowledge checks → 15. Module 05 exit gate → 16. References and further study
- **Check:** Which claim in "Why release metrics can lie" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m05.c05`
- Next: `rag.m06.c01`
- Source chapter: `../chapters/rag.m05.c06.md`
- Lab directory: `../labs/rag.m05.c06/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
