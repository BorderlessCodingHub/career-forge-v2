# Study Guide — Authorization-Aware Retrieval and Tenant Isolation

**Chapter:** `rag.m05.c04` · **Path:** Foundations to Production · **Status:** guided draft for student validation
**Purpose:** Study in short, self-contained sessions. Complete the original hands-on lab and full chapter exercises separately.

## What you must be able to demonstrate

1. Distinguish authentication, authorization, retrieval scope, and relevance.
2. Design trusted multi-tenant and per-document/chunk access decisions before ranking.
3. Test direct access, revocation, caches, context assembly, and version changes.
4. Defend an isolation architecture and identify the validations needed before deployment.

## Suggested reading sessions

**Orientation:** Read the scenario, engineering question and chapter goals first (approximately 3 minutes).

### Session 1 — The first mental model: three decisions, not one
- **Estimated:** 17 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 2. The first mental model: three decisions, not one → 3. A concrete threat model → 4. Where the authorization decision belongs → 5. Filter-before-top-k versus filter-after-top-k → 6. Access metadata starts at the source → 7. The lab architecture: deliberately small, enforceable contracts
- **Check:** Why must an access decision be rechecked after retrieval but before context assembly?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 2 — Authorization models: tenant-wide, group, user, classification
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 8. Authorization models: tenant-wide, group, user, classification → 9. Direct-ID access must use the same policy → 10. Revocation and the time-of-check/time-of-use problem → 11. Cache design is an authorization decision → 12. Isolation strategies in real vector and search backends → 13. Tenant and policy drift during ingestion
- **Check:** What happens to a cache entry when the document ACL changes?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

### Session 3 — Reproducible lab experiment
- **Estimated:** 15 minutes of guided reading and self-check (indicative; code may take longer)
- **Read:** 14. Reproducible lab experiment → 15. Common failure modes and the earliest useful intervention → 16. Designing a realistic test matrix → 17. Exercises → 18. Exit gate and self-check → 19. Production checklist → 20. References, verification and attribution → Next chapter
- **Check:** Which claim in "Reproducible lab experiment" can you verify using this chapter, and what remains unproven?
- **Proof:** Write a one- or two-sentence answer citing a section, formula, test, or example from the chapter.

## Assessment and lab handoff

1. Answer each session check without rereading, then revisit the related section to correct gaps.
2. Run the chapter lab following its README and keep the test output or a reproducible report.
3. Complete the chapter’s original exercises; explain one observed limitation of its synthetic fixtures.
4. Keep the required module checkpoint separate from the chapter’s local lab. Chapter suites are not one integrated production system.

## Navigation

- Previous: `rag.m05.c03`
- Next: `rag.m05.c05`
- Source chapter: `../chapters/rag.m05.c04.md`
- Lab directory: `../labs/rag.m05.c04/`

The reading times are editorial estimates, **not measured student completion times**. The original technical content and references are retained; reading sessions are a pacing aid, not a reduction of scope.
