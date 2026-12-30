# Career Forge docs — index

**Entry:** [AGENTS.md](../AGENTS.md) · **Plan:** [V2-PLAN.md](./V2-PLAN.md) · **V3:** [V3-PLAN.md](./V3-PLAN.md)

Career Forge v2 — Borderless Labs (`labs.borderlesscoding.com/career-forge`). Linear workspace [borderless-coding](https://linear.app/borderless-coding) · team **Borderless Labs** (`LABS01`) · project **Career Forge**.

---

## Living dashboards

| Doc | Purpose |
|-----|---------|
| [V2-PLAN.md](./V2-PLAN.md) | Canonical execution plan · decision log · F1–F3 |
| [V3-PLAN.md](./V3-PLAN.md) | V3a — Continuity email, Video References, Stripe $7, Sentry DSN |
| [ROADMAP.md](./ROADMAP.md) | Current phase · CAR issues · deps |
| [STATUS.md](./STATUS.md) | Phase gates · cost gate · last merge |
| [CHECKPOINT.md](./CHECKPOINT.md) | Product + architecture overview for agents |

## Core chain

| # | Doc | Purpose |
|---|-----|---------|
| 1 | [V2-PLAN.md](./V2-PLAN.md) | What v2 is and the locked decisions |
| 2 | [ROADMAP.md](./ROADMAP.md) | What to work on now |
| 3 | [STATUS.md](./STATUS.md) | What's done / blocked |
| 4 | [CHECKPOINT.md](./CHECKPOINT.md) | Product flow, routes, API, AI, data, deploy |
| 5 | [AGENT-DELIVERY.md](./AGENT-DELIVERY.md) | Triple QA gate |
| 6 | [ARCHITECTURE.md](./ARCHITECTURE.md) | Backend Mermaid / module map |
| 7 | [DEPLOY-LABS-MANUAL.md](./DEPLOY-LABS-MANUAL.md) | Labs path deploy runbook |
| 8 | [CURSOR-CLOUD.md](./CURSOR-CLOUD.md) | Cloud agent bootstrap · Linear |

## Engineering

| Doc | Purpose |
|-----|---------|
| [engineering/EXECUTION-FLOW.md](./engineering/EXECUTION-FLOW.md) | E2E execution tree |
| [engineering/AI-EXECUTION.md](./engineering/AI-EXECUTION.md) | GraphExecutor internals |
| [engineering/REPO-STRUCTURE.md](./engineering/REPO-STRUCTURE.md) | Canonical layout |
| [engineering/AGENT-LIFECYCLE.md](./engineering/AGENT-LIFECYCLE.md) | Session planning · P/S/B · QA |
| [engineering/DEPLOY-VPS.md](./engineering/DEPLOY-VPS.md) | Alternate VPS notes (Labs path is primary) |
| [engineering/MEMBERSHIP.md](./engineering/MEMBERSHIP.md) | CAR-45 soft label · Borderless `GET members?email=` contract |
| [engineering/ENTITLEMENT.md](./engineering/ENTITLEMENT.md) | Paywall · one forge for `external`, then the subscription · billing summary and portal (ADR-005, ADR-018) |
| [engineering/FUNDAMENTALS-INGESTION.md](./engineering/FUNDAMENTALS-INGESTION.md) | Section blueprint · chapter is canonical · section ready |

## Product decisions (ADRs)

| Doc | Purpose |
|-----|---------|
| [decisions/README.md](./decisions/README.md) | ADR index |
| [ADR-001 adaptive diagnosis](./decisions/ADR-001-adaptive-diagnosis-ctrr.md) | CTRR loop brand · Interviewer/Judge · CV policy (**binding in v2**) |
| [ADR-002 universal profile](./decisions/ADR-002-universal-profile-framework.md) | 5 profile dims — **keys live in prod**; no F2 schema migration |
| [ADR-003 forge recovery](./decisions/ADR-003-forge-recovery-auth-scaffold.md) | Auth scaffold + forge artifacts (timing → ADR-005) |
| [ADR-004 canonical skill content](./decisions/ADR-004-canonical-skill-content.md) | N:1 still stands; unit and node attach superseded by ADR-010 |
| [ADR-005 identity gate](./decisions/ADR-005-identity-gate-product-entry.md) | Email identity at product entry · one forge for `external`, then the Paywall · public Bancada (§7) |
| [ADR-010 Fundamentals](./decisions/ADR-010-fundamentals.md) | One reading per Goal, off the Roadmap |
| [ADR-011 learner agent credential](./decisions/ADR-011-learner-agent-credential.md) | Coding agent lists Roadmaps, reads the active one, ticks checklist |
| [ADR-012 session cookie](./decisions/ADR-012-email-identity-session-cookie.md) | Email identity session in an HttpOnly cookie |
| [ADR-013 official assessments](./decisions/ADR-013-official-assessments-per-roadmap.md) | What counts for mastery · state kept per Roadmap |
| [ADR-014 study and assistance](./decisions/ADR-014-study-and-assistance.md) | Study page · private evidence · Tutor and Mentor pause in official attempts |
| [ADR-015 learner data](./decisions/ADR-015-learner-data-control.md) | Résumé, conversations, sharing, export, deletion |
| [ADR-016 Express diagnosis](./decisions/ADR-016-express-diagnosis.md) | Express beside the interview |
| [ADR-017 studio identity](./decisions/ADR-017-studio-identity.md) | Look and navigation of the learner area · Bancada |
| [ADR-018 account](./decisions/ADR-018-account-reminders-subscription.md) | Account, preferences, reminder days, subscription |
| [product/ESTUDIO-BORDERLESS.md](./product/ESTUDIO-BORDERLESS.md) | Learner area: the 42 decisions, scope and acceptance (LABS01-251) |
| [product/DIAGNOSIS-INTERVIEW.md](./product/DIAGNOSIS-INTERVIEW.md) | Engineering spec · API · sequence |
| [product/learner-mail-absolute-links.md](./product/learner-mail-absolute-links.md) | Learner letters carry an absolute URL · grill lock 2026-10-18 |

## Research

| Doc | Purpose |
|-----|---------|
| [OpenAI web search + LangChain](./research/openai-web-search-langchain.md) | Native `web_search`, content_blocks, citations |

## Design

| Doc | Purpose |
|-----|---------|
| [claude-design-docs/](../claude-design-docs/) | Screens, flow and tokens of the learner area; first prototype |

## Archive

| Doc | Purpose |
|-----|---------|
| [archive/](./archive/) | Hackathon SPRINT-BOARD, early forge sketch, historical sync notes |

## Agent harness

| Resource | Purpose |
|----------|---------|
| [.cursor/rules/](../.cursor/rules/) | Delivery · end-task · ai-execution |
| [.cursor/skills/](../.cursor/skills/) | Gate procedures |
| [.cursor/hooks.json](../.cursor/hooks.json) | Session lifecycle |
