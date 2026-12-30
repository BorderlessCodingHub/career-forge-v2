# Architecture Decision Records (ADRs)

Immutable **business + architecture decisions** for Career Forge. Agents must read relevant ADRs before changing related code.

| ADR | Status | Topic |
|-----|--------|-------|
| [ADR-001](./ADR-001-adaptive-diagnosis-ctrr.md) | **Accepted · binding in v2** | Adaptive diagnosis (CTRR loop brand + Interviewer/Judge) |
| [ADR-002](./ADR-002-universal-profile-framework.md) | **Keys live in prod** | 5 profile dims (`motivation_goal` … `constraints`); no F2 schema migration |
| [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) | **Accepted** (timing / free forge → ADR-005) | Forge recovery + auth scaffold (pre-Borderless) |
| [ADR-004](./ADR-004-canonical-skill-content.md) | **Superseded in part** by ADR-010 | Canonical skill content — N:1 still stands; unit and node attach do not |
| [ADR-005](./ADR-005-identity-gate-product-entry.md) | **Accepted** | Identity gate at product entry (CAR-57) · one forge for `external`, then the paywall · public Bancada at `/` (§7) |
| [ADR-006](./ADR-006-sign-out-jti-revocation.md) | **Accepted** | Sign out + JWT jti revocation |
| [ADR-007](./ADR-007-reference-viewer.md) | **Accepted** | Reference viewer `/reference` — not overlay, not `/learn` |
| [ADR-008](./ADR-008-borderless-password-credential-check.md) | **Accepted** | Borderless password = credential check; Career Forge stays IdP |
| [ADR-009](./ADR-009-provider-switch-openrouter.md) | **Accepted** | Provider switch — OpenRouter behind one Access desk control |
| [ADR-010](./ADR-010-fundamentals.md) | **Accepted** | Fundamentals — one reading per Goal, off the Roadmap |
| [ADR-011](./ADR-011-learner-agent-credential.md) | **Accepted** | Learner agent credential — Coding agent reads the active Roadmap and ticks checklist |
| [ADR-012](./ADR-012-email-identity-session-cookie.md) | **Accepted** | Email identity session — HttpOnly cookie `cf_email_session`; browser does not hold the JWT |
| [ADR-013](./ADR-013-official-assessments-per-roadmap.md) | **Accepted** | Mastery comes from official assessments, kept per Roadmap; the mock interview never counts |
| [ADR-014](./ADR-014-study-and-assistance.md) | **Accepted** | Study page, private evidence, and assistants that pause during an official attempt |
| [ADR-015](./ADR-015-learner-data-control.md) | **Accepted** | Learner data: résumé read once, conversations deleted, evidence checked, export, honest deletion |
| [ADR-016](./ADR-016-express-diagnosis.md) | **Accepted** | Express diagnosis beside the interview; the learner corrects the premises |
| [ADR-017](./ADR-017-studio-identity.md) | **Accepted** | Studio identity for the learner area only, reversible |
| [ADR-018](./ADR-018-account-reminders-subscription.md) | **Accepted** | Account, Preferences and Subscription screens; days and time of a reminder |
| [ADR-019](./ADR-019-generated-skill-belongs-to-the-roadmap.md) | **Accepted** | A generated skill belongs to the Roadmap; the shared row is only an anchor |

v2 execution decisions (cost pool, auth platform, goals): [V2-PLAN.md](../V2-PLAN.md) decision log.

## When to add an ADR

- Product rule that outlives a single Linear issue (audience, AI-first constraint, rubric model)
- Replacing a prior approach (supersedes section required)
- Cross-cutting decision touching FE + BE + prompts

## When **not** to add an ADR

- Implementation detail covered by `docs/product/` or `docs/engineering/`
- Phase-only scope already in Linear acceptance criteria or V2-PLAN

## Agent workflow

1. `AGENTS.md` → find ADR link for your task type
2. Read ADR (**why**) + `docs/product/*` spec (**how**)
3. Cursor rule with matching `globs` activates on file edit
4. Update ADR only via new ADR that **supersedes** — never silent drift
