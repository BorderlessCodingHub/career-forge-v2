# Study Guide — Reliability: Timeouts, Retries, Caching and Recovery

**Chapter:** `rag.m05.c05` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Apply end-to-end deadlines, bounded retries, backoff, and circuit breakers without amplifying outages.
2. Degrade safely without generating unsupported answers or losing freshness and authorization.
3. Protect caches and ingestion with permission-aware invalidation and idempotent rollback.
4. Test injected failures and describe limits of the local reliability experiment.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — Source orientation: what the supplied course actually teaches
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. Source orientation: what the supplied course actually teaches → 3. The mental model: correctness must survive degradation → 4. Draw the failure boundaries before adding retries → 5. Start with an end-to-end deadline → 6. Retry only when the operation can safely be repeated → 7. Backoff, jitter and retry amplification → 8. Circuit breakers are admission control, not a retry substitute
- **Check:** When can retry make an outage or side effect worse?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Safe degradation: fall back in capability, not in truthfulness
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 9. Safe degradation: fall back in capability, not in truthfulness → 10. Cache keys are part of the security boundary → 11. TTL is a maximum age, not permission to ignore revocation → 12. Read retries and write retries have different semantics → 13. A small transaction example → 14. Retry configuration is an economic decision → 15. The executable lab: architecture and test plan
- **Check:** What constitutes a safe fallback if the model provider is unavailable?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Reproduced scenario results
- **Estimated:** 16 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 16. Reproduced scenario results → 17. Failure modes and the earliest useful intervention → 18. Observability contracts for reliability → 19. Exercises → 20. Exit gate and self-check → 21. Production readiness checklist → 22. References, verification and attribution → Next chapter
- **Check:** Which claim in "Reproduced scenario results" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m05.c04`
- Next: `rag.m05.c06`
- Source chapter: `../chapters/rag.m05.c05.md`
- Lab directory: `../labs/rag.m05.c05/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
