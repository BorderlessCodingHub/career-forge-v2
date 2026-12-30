# ROADMAP — Career Forge v2

> **Plan:** [V2-PLAN.md](./V2-PLAN.md) · **V3:** [V3-PLAN.md](./V3-PLAN.md) · **Status:** [STATUS.md](./STATUS.md) · **Linear:** [borderless-coding](https://linear.app/borderless-coding) · team **Borderless Labs** (`LABS01`) · project **Career Forge**

> Open work lives on that team and project. Links to `linear.app/career-forge-v2/issue/CAR-*` are the pre-migration archive. `BOR2-*` was the previous key on this team; the current identifier is `LABS01` with the same number. Do not renumber them.

Branch format for new work: `LABS01-XX-title-slug` (strip a `feature/` or `username/` prefix).

Classify work as **[P]** parallel · **[S]** sequential · **[B]** blocker. Parallel-safe issues with deps satisfied → launch Task subagents in one message.

---

## Done — Estúdio Borderless

[LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251) — PR #154 (`04e529e`), recorded 2026-12-29. Scope: [ESTUDIO-BORDERLESS](./product/ESTUDIO-BORDERLESS.md). Decisions: [ADR-013 to ADR-018](./decisions/README.md) and [ADR-005](./decisions/ADR-005-identity-gate-product-entry.md) §7. Alembic `042` through `049`. Recreate the backend and the frontend together. Production leftovers: [STATUS](./STATUS.md) § LABS01-251.

---

## Current focus — V3a

**Phase 3 closed 2026-09-22** (F3a/F3b/F3c shipped). [pt-BR learner interface (i18n)](https://linear.app/career-forge-v2/issue/CAR-37) was parked outside that phase, **reopened into V3a** on 2026-10-08, and redrawn on 2026-10-10 to learner chrome only. Chrome catalogs merged in PR #100 (`a088da6`) and the issue is **Done**. Learner-facing model text ([CAR-133](https://linear.app/career-forge-v2/issue/CAR-133)) is **Done** — PR #101 (`59e26da`). The forge roadmap follows the stored locale ([CAR-132](https://linear.app/career-forge-v2/issue/CAR-132)).

**Plan:** [V3-PLAN.md](./V3-PLAN.md) · map [Career Forge V3](https://linear.app/borderless-coding/issue/LABS01-110). Entitlement amend 2026-10-08: one forge, then USD $7/mo.

**Epic:** [V3a](https://linear.app/borderless-coding/issue/LABS01-96). **Done:** [Continuity email](https://linear.app/career-forge-v2/issue/CAR-123) — PR #90 · [Customer Portal and Billing email](https://linear.app/career-forge-v2/issue/CAR-126) — PR #91 · [Forge roadmap in the learner locale](https://linear.app/career-forge-v2/issue/CAR-132) — PR #94 (`151cfe8`) · [Welcome and paywall say USD $7/mo](https://linear.app/career-forge-v2/issue/CAR-125) — PR #95 (`e43d7cd`) · [Sentry frontend DSN](https://linear.app/career-forge-v2/issue/CAR-127) — PR #96 (`a2936bf`) · [Read membership from the Borderless profile](https://linear.app/career-forge-v2/issue/CAR-128) — PR #97 (`0bedce8`); Alembic `024_borderless_profile_access`; `BORDERLESS_TOKEN_ENCRYPTION_KEY` or password mode does not start · [Career Forge password](https://linear.app/career-forge-v2/issue/CAR-129) — PR #98 (`257fee7`); Alembic `025_career_forge_password` and `026_email_confirmed_at` · [One forge, then the subscription](https://linear.app/career-forge-v2/issue/CAR-130) — PR #99 (`726be56`); Alembic `027_lifetime_forge_started_at` · [pt-BR learner interface](https://linear.app/career-forge-v2/issue/CAR-37) — PR #100 (`a088da6`) chrome catalogs; PR #92 (`736746a`) locale switch and Alembic `023_ui_locale` · [Learner-facing model text](https://linear.app/career-forge-v2/issue/CAR-133) — PR #101 (`59e26da`). **Done:** [Learner emails in the stored locale](https://linear.app/career-forge-v2/issue/CAR-131) — PR #110 (`31722fa`); a stored pt-BR locale sends the reviewed copy. PR #93 (`7c6911c`) wired the locale. **Done:** [Identity gate: Career Forge password first](https://linear.app/one-percent-better/issue/CAR-142) — PR #111 (`2e2f578`). The password card opens on the Career Forge form. Continue with Borderless opens the existing Borderless form. **Done:** [Welcome marketing body in pt-BR](https://linear.app/one-percent-better/issue/CAR-143) — PR #112 (`7542cf0`). `/welcome` follows the locale cookie. No cookie stays English. Portuguese price is USD $7/mês. `/welcome/plg` is unchanged. **Done:** [LABS01-90](https://linear.app/borderless-coding/issue/LABS01-90) Video References — PR #150 (`9822af1`); Alembic `040_video_reference_attempted`; `YOUTUBE_API_KEY` or the pass skips. **[S]:** live keys after [Provision Stripe Price and keys for Labs](https://linear.app/career-forge-v2/issue/CAR-121) and one sandbox Checkout. No V3b.

**Done (not V3a):** [Provider switch](https://linear.app/one-percent-better/issue/CAR-134) epic **Done** 2026-10-12 — [ADR-009](./decisions/ADR-009-provider-switch-openrouter.md). **[B]** [CAR-135](https://linear.app/one-percent-better/issue/CAR-135) guard **Done** — PR #102 (`da3e78f`); Alembic `028_provider_switch`. **[P]** [CAR-136](https://linear.app/one-percent-better/issue/CAR-136) model chat **Done** — PR #103 (`ca16709`); Alembic `029_graph_run_provider`. **[P]** [CAR-137](https://linear.app/one-percent-better/issue/CAR-137) diagnosis pin **Done** — PR #104 (`ef0f8d1`); Alembic `030_diagnosis_session_provider`. A diagnosis session keeps the Run provider from its start. **[P]** [CAR-138](https://linear.app/one-percent-better/issue/CAR-138) Forge search **Done** — PR #105 (`fc388ed`). A forge keeps the search path captured when that run starts. Direct search stays on OpenAI `web_search`. The gateway uses `openrouter:web_search` with engine `auto`. **[P]** [CAR-139](https://linear.app/one-percent-better/issue/CAR-139) Access desk **Done** — PR #106 (`c4f20ca`). The desk shows the current choice. Nothing stored is the Direct provider with no writer. A write shows that Operator and time. Editor alone does not get the control. **[P]** [CAR-140](https://linear.app/one-percent-better/issue/CAR-140) Forge stream errors **Done** — PR #107 (`c0badca`). The live Forge screen shows a retry sentence. The stream does not carry the provider dump. Key URLs stay out of the stored run error. **[P]** [CAR-141](https://linear.app/one-percent-better/issue/CAR-141) Gmail SMTP **Done** — PR #109 (`fa41bbb`). `MAILER_BACKEND=smtp` sends through `smtp.gmail.com:587`. The SMTP user is the address in `MAIL_FROM`. Default stays `log`.

**Done:** [LABS01-142](https://linear.app/borderless-coding/issue/LABS01-142) — PR #117 (`a3ee710`). Public Privacy, Terms, and Security pages in `cf_locale`. The Welcome footer opens them. Terms §6 is the refund text.

**Done:** [LABS01-140](https://linear.app/borderless-coding/issue/LABS01-140) — PR #116 (`111ea98`). A sync with empty exercises and references keeps the stored checklist. The forge complete page does not write a thin graph back into the session.

**Done:** PR #121 (`65ae316`). Learner letters carry an absolute URL. No Linear issue. On Labs, `FRONTEND_URL=https://labs.borderlesscoding.com/career-forge`.

**Done:** [LABS01-165](https://linear.app/borderless-coding/issue/LABS01-165) — PR #123 (`d7dc694`). Diagnosis calls `gpt-5.6-luna` after OpenAI retired `gpt-4.1-nano` on 2026-10-23. No migration. Deployed to Labs.

**Done:** [LABS01-168](https://linear.app/borderless-coding/issue/LABS01-168) — PR #124 (`394f1ba`). Career Forge sign-up stores an optional phone as E.164 on `users.phone`. Run Alembic `031_user_phone`. A blank number stores null. Privacy sections 2 and 7 name the number.

**Done:** [LABS01-199](https://linear.app/borderless-coding/issue/LABS01-199) — PR #127 (`b59586c`) and PR #128 (`9a477a7`), recorded 2026-11-06. Password mode signs in with Borderless OAuth. Career Forge still mints the session. Run Alembic `033_borderless_refresh_token`. The client id and secret must be listed on the backend service.

**Done:** [LABS01-170](https://linear.app/borderless-coding/issue/LABS01-170) — PR #125 (`d099f42`), recorded 2026-11-05. A signed-in learner with an account email leaves a product note at `/feedback`. The page says a reply comes soon from careerforgelabs@gmail.com. Run Alembic `032_learner_feedback_notes`. An empty `FEEDBACK_NOTIFY_EMAIL` sends no notice. Access operators mark Replied.

**Done:** [LABS01-218](https://linear.app/borderless-coding/issue/LABS01-218) — PR #130 (`365cbc7`), recorded 2026-11-21. A new forge saves a Reference only when that run's search returned it and it is free to use. The timeline still shows the raw search. Roadmaps already saved are not rewritten. No migration.

**Done:** [LABS01-219](https://linear.app/borderless-coding/issue/LABS01-219) — PR #131 (`27b62a0`), recorded 2026-11-22, with [LABS01-220](https://linear.app/borderless-coding/issue/LABS01-220), [LABS01-221](https://linear.app/borderless-coding/issue/LABS01-221), and [LABS01-222](https://linear.app/borderless-coding/issue/LABS01-222). Fundamentals is one reading per Goal ([ADR-010](./decisions/ADR-010-fundamentals.md)). A signed-in learner opens it from the top bar. RAG has English and pt-BR. Agents, evals, and fine-tuning have English. A Node does not offer the skill lesson. No migration.

**Done:** [LABS01-223](https://linear.app/borderless-coding/issue/LABS01-223) — PR #132 (`5c440ac`), recorded 2026-11-22. The page stays `/fundamentals/{goal_id}`. Next rewrites `GET /fundamentals` and `GET /fundamentals/{goal_id}/guide` to the API. No migration. Recreate the backend and the frontend together.

**Done:** PR #133 (`701b3c5`), recorded 2026-11-22. No Linear issue. The trail name is the title on the left of the artifact header. Mentor report is the only filled button. The other header variants stay on the local branch `prototype/artifact-header`. No migration. Recreate the frontend.

**Done:** PR #134 (`1b80cf4`), recorded 2026-11-22. No Linear issue. Setup, sign-in, and the artifact header share `LearnerTopbarActions`. Fundamentals, Feedback, and sign out are quiet text. Mentor report stays the only filled button, on the artifact header only. No migration. Recreate the frontend.

**Done:** PR #136 (`6ee088a`), recorded 2026-11-29. Fundamentals volume ingest ([LABS01-224](https://linear.app/borderless-coding/issue/LABS01-224)–[LABS01-229](https://linear.app/borderless-coding/issue/LABS01-229)). Thirty chapter sections per Goal under `data/fundamentals/*/sections`. No migration.

**Done:** [LABS01-231](https://linear.app/borderless-coding/issue/LABS01-231) — PR #137 (`8eac58e`), recorded 2026-11-29. Sentry init uses `data_collection` for sentry-sdk 3 so the API boots when `SENTRY_DSN` is set. No migration. Recreate the backend.

**Done:** [LABS01-230](https://linear.app/borderless-coding/issue/LABS01-230) — PR #139 (`3a5523e`), recorded 2026-11-29. The Fundamentals guide serves published chapter sections from the goal manifest. Locale editions remain the fallback. No migration. Recreate the backend and the frontend together.

**Done:** [LABS01-232](https://linear.app/borderless-coding/issue/LABS01-232) — PR #141 (`7a3d4d2`), recorded 2026-11-29. Fundamentals chapters render inline bold, italic, code, and links. Tables and ordered lists land in the block parser. No migration. Recreate the frontend.

**Done:** [LABS01-233](https://linear.app/borderless-coding/issue/LABS01-233) — PR #142 (`8e7e6c0`), recorded 2026-11-29. Authenticated lab zip download per section; chapter UI shows Download lab when available. No migration. Recreate the backend and the frontend together.

**Done:** [LABS01-250](https://linear.app/borderless-coding/issue/LABS01-250) — PR #153 (`5364b44`), recorded 2026-12-22. `POST /mcp` `tools/call` returns a CallToolResult. Success carries `content`, `structuredContent`, and `isError: false`. Tool failures are HTTP 200 with `isError: true`. A missing credential stays 401. An unknown tool stays a JSON-RPC error. No migration. Recreate the backend.

**Done:** [LABS01-249](https://linear.app/borderless-coding/issue/LABS01-249) — PR #152 (`3da977d`), recorded 2026-12-20. [ADR-012](./decisions/ADR-012-email-identity-session-cookie.md). Email identity lives in HttpOnly cookie `cf_email_session`. Login JSON omits `access_token`. Learner calls stay same-origin. `GET /auth/session` returns `external_id`. Cookie mutations need an allowlisted Origin. OTP or resume conflict holds a pending adopt on this browser. Sign out uses the cookie and retries if revoke is not confirmed. Run Alembic `041_pending_email_adopt`. Recreate the backend and the frontend together.

**Done:** [LABS01-237](https://linear.app/borderless-coding/issue/LABS01-237) — PR #151 (`14df11c`), recorded 2026-12-16. [ADR-011](./decisions/ADR-011-learner-agent-credential.md). `teach_next_node` returns a fixed skill for the Next Node. The tool takes no arguments and does not call a model. The Coding agent writes one markdown lesson in a directory she names. The act does not mark a Task or a Reference. No Next Node, or a Next Node with no Tasks, returns no skill. A credential she has already allowed can call it. The Allow screen lists the act. No migration. Recreate the backend and the frontend together.

**Done:** [LABS01-90](https://linear.app/borderless-coding/issue/LABS01-90) — PR #150 (`9822af1`), recorded 2026-12-12. One YouTube pass after `graph_ready`, off the Live Forge timeline. Each Node gets at most one Video Reference: 4–20 min, English, embeddable, any channel, no view floor. Official docs stay first. A failure leaves the documents and does not retry for that forge. An open Roadmap keeps the video when it syncs. `/reference` waits for the YouTube allowlist; the Escape hatch opens the watch URL until then. Run Alembic `040_video_reference_attempted`. Set `YOUTUBE_API_KEY` or the pass skips. Recreate the backend and the frontend together.

**Done:** PR #149 (`13adee4`), recorded 2026-12-06. No Linear issue. The signed-in Coding agent page hands the Learner agent credential once. She chooses Cursor, Claude Code, Codex, or OpenCode, and the page shows that client's block. The list keeps the name and the time. Reload clears the block. Another choice replaces the on-screen block and leaves the previous row. Revoking the shown row hides the block. Sign out does not revoke. `POST /mcp` accepts the copied `cfag_` secret and still accepts a one-hour OAuth access token. A missing header or a revoked credential is 401 and does not advertise `/.well-known`. OAuth routes and the Allow page stay. No migration. Recreate the backend and the frontend together.

**Done:** PR #148 (`51df3b1`), recorded 2026-12-06. No Linear issue. A Coding agent connects by OAuth and MCP. The page shows four commands: Cursor, Claude Code, Codex CLI, and OpenCode. Allow returns the browser to the client, and the token exchange creates that client's credential. She never sees the secret. Access lasts about an hour and refreshes until she revokes it. Sign out leaves it alive. Refuse or leave grants nothing. MCP lists Roadmaps, reads the active one, and marks one Task or one Reference on a Node that is not locked. HTTP `/agent` is no longer a door. Run Alembic `039`. Recreate the backend and the frontend together.

**Done:** PR #147 (`5a36236`), recorded 2026-12-06. No Linear issue. Below 1024px the signed-in bar keeps the brand, the trail title stays and truncates, and one quiet Account menu opens Fundamentals, Coding agent, Feedback, Mentor report, locale, and Sign out. At 1024px and above that cluster stays in the row. Mentor report stays the only filled action. The bar sits above the page and under the drawers. Welcome is unchanged. No migration. Recreate the frontend.

**Done:** PR #146 (`8a43926`), recorded 2026-12-05. No Linear issue. The connect prompt tells the Coding agent to open the system browser, send a browser User-Agent, keep polling the same visit on 401, store the secret once, and stop on 410. No migration. Recreate the frontend.

**Done:** PR #145 (`6d1d6d0`), recorded 2026-12-05. No Linear issue. Next forwards `/agent` on this site. The connect prompt uses only this site for the call and the Allow page. No migration. Recreate the frontend so the rewrite is baked.

**Done:** [LABS01-234](https://linear.app/borderless-coding/issue/LABS01-234), [LABS01-235](https://linear.app/borderless-coding/issue/LABS01-235), and [LABS01-236](https://linear.app/borderless-coding/issue/LABS01-236) — PR #144 (`5e88a2c`), recorded 2026-12-05. [ADR-011](./decisions/ADR-011-learner-agent-credential.md). A Coding agent opens a connect visit under a name it claims. Allow grants the Learner agent credential to that agent. She never sees the secret. The agent lists her Roadmaps, reads the active one, and marks or unmarks one Task or one Reference on a Node that is not locked. Sign out does not revoke the credential. `/coding-agent` lists, revokes, and shows the connect steps. Run Alembic `034` through `038`. Recreate the backend and the frontend together.

---

## Phase 3a (Rebrand + landing + pilots) — ✅ Completed

**Prerequisite:** F2 golden cases + Yuri GO (#1/#2/#3) — **met 2026-08-08**.  
**F3a humans after:** hard caps (P95 bump) + rebrand + marketing `/welcome`. **Product loop** requires Email identity ([ADR-005](./decisions/ADR-005-identity-gate-product-entry.md) / [CAR-57](https://linear.app/career-forge-v2/issue/CAR-57)) — not anon scaffold.  
**F3b:** [CAR-28](https://linear.app/career-forge-v2/issue/CAR-28) epic — email OTP IdP + Borderless membership (grill 2026-08-20; **not** issuer JWT). Gate **timing** + no free forge = [CAR-57](https://linear.app/career-forge-v2/issue/CAR-57). Follow-on [CAR-101](https://linear.app/career-forge-v2/issue/CAR-101): Borderless **password credential check**, CF still issuer ([ADR-008](./decisions/ADR-008-borderless-password-credential-check.md)).

Grill decisions: [V2-PLAN.md](./V2-PLAN.md) § Fase 3 (F3.1–F3.13). Amend 2026-08-13: `/welcome` EN · pt-BR → CAR-37 · motion → CAR-38. Amend 2026-08-14: `/welcome` copy → CAR-39. Amend 2026-08-20: F3b OTP pivot. Amend 2026-09-22: Phase 3 Done; CAR-37 deferred outside phase.

**Project:** [Phase 3a — Rebrand + landing + pilots](https://linear.app/career-forge-v2/project/phase-3a-rebrand-landing-pilots-ebc398e30d12)
### F3a — parallel **[P]**

| Issue | Title | Class | Status |
|-------|-------|-------|--------|
| [CAR-33](https://linear.app/career-forge-v2/issue/CAR-33) | Kill-switch P95 → 1.3639 (env + Labs) | [P] | **Done** — Labs live; repo default synced |
| [CAR-34](https://linear.app/career-forge-v2/issue/CAR-34) | Rebrand tokens + logo SVG + favicon | [P] | **Done** — PR #28 |
| [CAR-70](https://linear.app/career-forge-v2/issue/CAR-70) | Product chrome brand lockup (Career Forge + Borderless Labs) | [P] | **Done** — PR #51 |

### F3a — sequential

| Issue | Title | Class | Blocked by |
|-------|-------|-------|------------|
| [CAR-35](https://linear.app/career-forge-v2/issue/CAR-35) | Marketing `/welcome` (EN) | [S] | **Done** — PR #31 |
| [CAR-37](https://linear.app/career-forge-v2/issue/CAR-37) | pt-BR learner chrome | [P] | **Done** — PR #100 (`a088da6`). Left Phase 3 on 2026-09-22. Model text [CAR-133](https://linear.app/career-forge-v2/issue/CAR-133) **Done** — PR #101 |
| [CAR-38](https://linear.app/career-forge-v2/issue/CAR-38) | `/welcome` motion polish | [S] | **Done** — PR #32 |
| [CAR-39](https://linear.app/career-forge-v2/issue/CAR-39) | `/welcome` marketing copy (outcome hero) | [P] | **Done** — PR #34 |
| [CAR-40](https://linear.app/career-forge-v2/issue/CAR-40) | Marketing `/welcome/plg` (product-led) | [P] | **Done** — PR #35 |
| [CAR-41](https://linear.app/career-forge-v2/issue/CAR-41) | Preview premium landings A/B (static HTML, unlinked) | [P] | **Done** — PR #36 |
| [CAR-36](https://linear.app/career-forge-v2/issue/CAR-36) | 2 BASE/PSP pilots + F3a closeout note | [S] | **Done** |

**Phase 3a complete** (CAR-37 deferred). **CAR-57 Done** · **CAR-33–36 Done** · **CAR-38–41 Done** · **CAR-34 Done**.

### F3a — Welcome is Premium B ([CAR-48](https://linear.app/career-forge-v2/issue/CAR-48) map)

Spec locked 2026-08-22 ([CAR-54](https://linear.app/career-forge-v2/issue/CAR-54)). Honesty grill [CAR-53](https://linear.app/career-forge-v2/issue/CAR-53) **Done**; implementation [CAR-92](https://linear.app/career-forge-v2/issue/CAR-92) PR #70.

| Issue | Title | Class | Status |
|-------|-------|-------|--------|
| [CAR-49](https://linear.app/career-forge-v2/issue/CAR-49) | Tailwind 4 upgrade path on Next 14 | [P] | **Done** — research |
| [CAR-50](https://linear.app/career-forge-v2/issue/CAR-50) | Tailwind 4 upgrade contract | — | **Done** |
| [CAR-51](https://linear.app/career-forge-v2/issue/CAR-51) | Welcome port architecture | — | **Done** |
| [CAR-52](https://linear.app/career-forge-v2/issue/CAR-52) | Vite Premium B source after the port | — | **Done** |
| [CAR-54](https://linear.app/career-forge-v2/issue/CAR-54) | Welcome cutover spec lock | — | **Done** |
| [CAR-55](https://linear.app/career-forge-v2/issue/CAR-55) | Upgrade `apps/frontend` Tailwind 3 → 4 | [S] | **Done** — PR #45 |
| [CAR-56](https://linear.app/career-forge-v2/issue/CAR-56) | Welcome cutover: Premium B as `/welcome` | [S] | **Done** — PR #46 |
| [CAR-53](https://linear.app/career-forge-v2/issue/CAR-53) | Real Welcome proof | — | **Done** — grill 2026-08-25 |
| [CAR-91](https://linear.app/career-forge-v2/issue/CAR-91) | Welcome top bar: BASE/PSP included | [P] | **Done** — PR #70 |
| [CAR-92](https://linear.app/career-forge-v2/issue/CAR-92) | Welcome honesty pass | [S] | **Done** — PR #70 · follow-up PR #75 (`640+` gone, $15/mo) |
| [CAR-99](https://linear.app/career-forge-v2/issue/CAR-99) | Welcome testimonials: Borderless BASE/PSP stories | [P] | **Done** — PR #82 · ecosystem proof; CAR-93 still for CF pilots |
| [CAR-96](https://linear.app/career-forge-v2/issue/CAR-96) | Welcome Marketing week map unmounted | [P] | **Done** — PR #74 |

**F3a Welcome track complete** (CAR-53/91/92/93/96/99 **Done**). CAR-37 pt-BR left this phase and reopened into V3a (2026-10-08).

### F3b — email OTP auth + membership **[S]**

**Project:** [F3b — Email OTP auth + membership](https://linear.app/career-forge-v2/project/f3b-email-otp-auth-membership-53040eae6cbf) · ADR-003 + [ADR-005](./decisions/ADR-005-identity-gate-product-entry.md) · **F3b complete**

| Issue | Title | Class | Blocked by |
|-------|-------|-------|------------|
| [CAR-28](https://linear.app/career-forge-v2/issue/CAR-28) | Epic: Email OTP auth + Borderless membership | — | **Done** |
| [CAR-44](https://linear.app/career-forge-v2/issue/CAR-44) | Email OTP + post-forge upgrade (promote / chooser) | [S] | **Done** (gate **location** superseded by CAR-57) |
| [CAR-45](https://linear.app/career-forge-v2/issue/CAR-45) | Membership soft label (stub + Borderless members client) | [S] | **Done** — PR #41 |
| [CAR-47](https://linear.app/career-forge-v2/issue/CAR-47) | Send resume link by email | [S] | **Done** — PR #43 |
| [CAR-46](https://linear.app/career-forge-v2/issue/CAR-46) | Entitlement paywall (Stripe for external) | [S] | **Done** — PR #42 · **free forge superseded** by CAR-57 |
| [CAR-57](https://linear.app/career-forge-v2/issue/CAR-57) | Identity gate at product entry + paywall before diagnosis | [S] | **Done** — PR #49 |
| [CAR-69](https://linear.app/career-forge-v2/issue/CAR-69) | Sign out + JWT jti revocation | [S] | **Done** — PR #50 · [ADR-006](./decisions/ADR-006-sign-out-jti-revocation.md) |
| [CAR-100](https://linear.app/career-forge-v2/issue/CAR-100) | Pilot enter without OTP — exclusive `billing_pilot_emails` | [P] | **Done** — PR #83 · `IDENTITY_EMAIL_OTP=false` freeze |
| [CAR-101](https://linear.app/career-forge-v2/issue/CAR-101) | Epic: Borderless password login — CF stays IdP | — | **Done** — PR #85 · [ADR-008](./decisions/ADR-008-borderless-password-credential-check.md) |
| [CAR-102](https://linear.app/career-forge-v2/issue/CAR-102) | ADR-008 + `IDENTITY_METHOD` on identity-mode | [B] | **Done** — PR #85 |
| [CAR-103](https://linear.app/career-forge-v2/issue/CAR-103) | `users.borderless_user_id` column | [P] | **Done** — PR #85 |
| [CAR-104](https://linear.app/career-forge-v2/issue/CAR-104) | `POST /auth/signin` Borderless proxy | [S] | **Done** — PR #85 |
| [CAR-105](https://linear.app/career-forge-v2/issue/CAR-105) | 410 learner OTP/pilot in password mode | [S] | **Done** — PR #85 |
| [CAR-106](https://linear.app/career-forge-v2/issue/CAR-106) | IdentityGate email+password | [S] | **Done** — PR #85 |
| [CAR-107](https://linear.app/career-forge-v2/issue/CAR-107) | Env + Labs cutover (docs; repo default empty) | [S] | **Done** — PR #85 · flip Labs via DEPLOY-LABS-MANUAL §2.5 |
| [CAR-108](https://linear.app/career-forge-v2/issue/CAR-108) | Password mode: Borderless sign-in entitles | [P] | **Done** — PR #87 · drop members HTTP; ADR-008 amend |

**Ask Yuri:** password mode does **not** need `GET members?email=` (CAR-108). OTP / `pilot_enter` still use membership HTTP when those modes are on.

### F3c — Operator console — ✅ Completed

Spec [CAR-58](https://linear.app/career-forge-v2/issue/CAR-58) **Done**. Identity is a second Career Forge OTP (`provider=operator`), not learner OTP + allowlist. Six Feature CARs delivered the sequence identity → shell → (Access writes ∥ Content) → Access UI → docs.

| Issue | Title | Class | Status |
|-------|-------|-------|--------|
| [CAR-75](https://linear.app/career-forge-v2/issue/CAR-75) | Operator identity — OTP, operators table, session cookie | [S] | **Done** — PR #52 |
| [CAR-76](https://linear.app/career-forge-v2/issue/CAR-76) | Operator console shell — path, desk tabs, roles | [S] | **Done** — PR #53 |
| [CAR-77](https://linear.app/career-forge-v2/issue/CAR-77) | Access desk writes + audit | [S] | **Done** — PR #59 |
| [CAR-79](https://linear.app/career-forge-v2/issue/CAR-79) | Content sidecar + desk | [P] | **Done** — PR #61 |
| [CAR-78](https://linear.app/career-forge-v2/issue/CAR-78) | Access card UI | [S] | **Done** — PR #60 |
| [CAR-80](https://linear.app/career-forge-v2/issue/CAR-80) | F3c docs amend | [S] | **Done** — PR #63 |
| [CAR-87](https://linear.app/career-forge-v2/issue/CAR-87) | Pilot billing emails — table, gate, API | [S] | **Done** — PR #65 |
| [CAR-88](https://linear.app/career-forge-v2/issue/CAR-88) | Access desk UI — pilot billing email list CRUD | [S] | **Done** — PR #66 |

#### Supporting fixes delivered during F3c

| Issue | Title | Class | Status |
|-------|-------|-------|--------|
| [CAR-81](https://linear.app/career-forge-v2/issue/CAR-81) | Mailer env in compose + deploy git-sync | [P] | **Done** — PR #54 |
| [CAR-82](https://linear.app/career-forge-v2/issue/CAR-82) | OTP verify 401 with stale access token | [P] | **Done** — PR #56 |
| [CAR-83](https://linear.app/career-forge-v2/issue/CAR-83) | Inject JWT_SECRET into compose | [P] | **Done** — PR #57 |
| [CAR-84](https://linear.app/career-forge-v2/issue/CAR-84) | Resend User-Agent (Cloudflare 1010) | [P] | **Done** — PR #58 |

**F3c complete:** CAR-75 → CAR-76 → (CAR-77 ∥ CAR-79) → CAR-78 → CAR-80.

### Product loop — Canonical skill content + Node References

| Issue | Title | Class | Status |
|-------|-------|-------|--------|
| [CAR-94](https://linear.app/career-forge-v2/issue/CAR-94) | Canonical skill content (`/learn/{skill_id}`) | [P] | **Done** — PR #71 · ADR-004 inventory lookup + deterministic attach |
| [CAR-95](https://linear.app/career-forge-v2/issue/CAR-95) | Pilot RAG canonical bodies (5 must-haves) | [P] | **Done** — PR #72 · git bodies; Operator `published` still required |
| [CAR-97](https://linear.app/career-forge-v2/issue/CAR-97) | `/learn` additive blocks (figure, callout, quiz) | [S] | **Done** — PR #76 · parser + LearnContent; no body rewrite |
| [CAR-98](https://linear.app/career-forge-v2/issue/CAR-98) | Replace `rag-embeddings` canonical body | [S] | **Done** — PR #77 · embeddings fundamentals + figure `basePath` |
| [CAR-85](https://linear.app/career-forge-v2/issue/CAR-85) | In-product Reference viewer (`/reference`) | [P] | **Done** — PR #62 · [ADR-007](./decisions/ADR-007-reference-viewer.md) |
| [CAR-86](https://linear.app/career-forge-v2/issue/CAR-86) | Reference source card (blocked iframe fallback) | [P] | **Done** — PR #64 · ADR-007 amend |
| [CAR-89](https://linear.app/career-forge-v2/issue/CAR-89) | Embed allowlist: persist proven hosts (API + learner GET) | [P] | **Done** — PR #67 · ADR-007 amend |
| [CAR-90](https://linear.app/career-forge-v2/issue/CAR-90) | Operator embed queue + `/reference` reads live allowlist | [S] | **Done** — PR #68 · ADR-007 amend |

---

## Observability — LangSmith cost (cross-cutting)

Grill 2026-08-19 — hybrid Postgres gate + LangSmith analytics. CAR-7 `cost_gate.py` stays synthetic; production rollup → CAR-43.

| Issue | Title | Class | Status |
|-------|-------|-------|--------|
| [CAR-42](https://linear.app/career-forge-v2/issue/CAR-42) | LangSmith metadata on StructuredToolClient (PR1) | [P] | **Done** — PR #37 · `ai/tracing.py` · 5 callers tagged |
| [CAR-43](https://linear.app/career-forge-v2/issue/CAR-43) | GraphRun ↔ LangSmith link + cost-report (PR2) | [S] | **Done** — PR #38 · migration `010` · GraphExecutor capture · `./scripts/cost-report` |

**Observability track complete** (CAR-42 + CAR-43). CAR-7 `cost_gate.py` remains the synthetic gate.

---

## Phase 1 (Infra + cost gate) — ✅ Completed

**Gate:** cost report + budget (hard R$500 / approval ≤ R$700) — **Yuri GO 2026-08-08**.

### Track A — unblocked now **[P]**

| Issue | Title | Class |
|-------|-------|-------|
| [CAR-5](https://linear.app/career-forge-v2/issue/CAR-5) | Swap goals + minimal catalog seeds (LLM tracks) | [P] ✅ Done |
| [CAR-6](https://linear.app/career-forge-v2/issue/CAR-6) | Cost instrumentation (global pool + per-user cap) | [P] ✅ Done |
| [CAR-8](https://linear.app/career-forge-v2/issue/CAR-8) | Draft must-have nodes (4 LLM goals) | [P] ✅ Done |

### Track A — sequential

| Issue | Title | Class | Blocked by |
|-------|-------|-------|------------|
| [CAR-7](https://linear.app/career-forge-v2/issue/CAR-7) | Synthetic cost gate run + Yuri report | [S] ✅ Done | Report delivered — **Yuri GO 2026-08-08** |
| [CAR-13](https://linear.app/career-forge-v2/issue/CAR-13) | Re-enable auto-deploy on push to `main` | [S] ✅ Done | Paused in CAR-7; restored `push: branches: [main]` |

### Track B — Labs path / streaming **[B]**

| Issue | Title | Class |
|-------|-------|-------|
| [CAR-9](https://linear.app/career-forge-v2/issue/CAR-9) | Labs path `/career-forge` via reverse proxy | [B] ✅ Done (not host nginx) |
| [CAR-21](https://linear.app/career-forge-v2/issue/CAR-21) | Labs forge SSE stream broken (reverse proxy) | [B] ✅ Done |
| [CAR-30](https://linear.app/career-forge-v2/issue/CAR-30) | Labs roadmap GET HTML (page vs API collision) | [B] ✅ Done |

---

## Track — Forge recovery + auth scaffold (∥ F2) — ✅ epic closed

**Project:** [Forge recovery + auth scaffold](https://linear.app/career-forge-v2/project/forge-recovery-auth-scaffold-fab4691ea85e)  
**ADR:** [ADR-003](./decisions/ADR-003-forge-recovery-auth-scaffold.md) · grill 2026-07-30 · close-out grill 2026-08-01  
**Epic [CAR-22](https://linear.app/career-forge-v2/issue/CAR-22) Done** (MVP + Slice 2). Slice 3 deferred. **Next:** F2.

### MVP

| Issue | Title | Class | Blocked by |
|-------|-------|-------|------------|
| [CAR-22](https://linear.app/career-forge-v2/issue/CAR-22) | Epic: Forge recovery + auth scaffold | — | ✅ Done |
| [CAR-23](https://linear.app/career-forge-v2/issue/CAR-23) | AuthProvider + anon JWT Bearer middleware | [P] ✅ Done | — |
| [CAR-24](https://linear.app/career-forge-v2/issue/CAR-24) | `forge_artifacts` + persist on forge complete | [S] ✅ Done | CAR-23 |
| [CAR-25](https://linear.app/career-forge-v2/issue/CAR-25) | List / open + freeze-before-promote | [S] ✅ Done | CAR-24 |
| [CAR-27](https://linear.app/career-forge-v2/issue/CAR-27) | Share + resume tokens + landing Continue | [S] ✅ Done | CAR-25 |
| [CAR-26](https://linear.app/career-forge-v2/issue/CAR-26) | Forge SSE stream ticket | [S] ✅ Done | CAR-23; Labs SSE CAR-21 Done |

**Start order:** CAR-23 first → CAR-24 → CAR-25 → CAR-27; CAR-26 ∥ after CAR-23.

### Slice 2 / 3

| Issue | Title | Class |
|-------|-------|-------|
| [CAR-29](https://linear.app/career-forge-v2/issue/CAR-29) | Slice 2: `/forges` UI + optional email + diagnosis profile | [S] ✅ Done |
| [CAR-31](https://linear.app/career-forge-v2/issue/CAR-31) | Polish `/forges` list UX — scan & open hierarchy | [P] ✅ Done |
| [CAR-28](https://linear.app/career-forge-v2/issue/CAR-28) | Epic F3b: Email OTP + membership (was issuer Slice 3) | [S] → **F3b** — CAR-44 + CAR-45 + CAR-46 + CAR-47 **Done** |

---

## Phase 2 — Goals LLM + prompts + english-first — ✅ Completed

**Project:** [Phase 2 — Goals LLM + prompts + english-first](https://linear.app/career-forge-v2/project/phase-2-goals-llm-prompts-english-first-40c6a783a3b3) **Completed**  
**Prerequisite:** F1 cost GO (Yuri); must-haves frozen for harness/golden acceptance (CAR-8 sign-off or silence baseline).  
**No real students.** Mentor out of scope. Acceptance: golden cases + ≥70% **post-forge** must-have coverage — **met 2026-08-08**.

Grill decisions locked in [V2-PLAN.md](./V2-PLAN.md) § Fase 2 (2026-07-25).

| Issue | Title | Class | Blocked by |
|-------|-------|-------|------------|
| [CAR-14](https://linear.app/career-forge-v2/issue/CAR-14) | CTRR prompt/rubric recalibration + light validation align | [S] ✅ Done | — |
| [CAR-15](https://linear.app/career-forge-v2/issue/CAR-15) | Soft gate: global CTRR bar + lean forge prune + warnings | [S] ✅ Done | CAR-14 ✅ |
| [CAR-16](https://linear.app/career-forge-v2/issue/CAR-16) | English-first hard cutover (UI + prompts + reports) | [P] ✅ Done | — (∥ CAR-32) |
| [CAR-32](https://linear.app/career-forge-v2/issue/CAR-32) | Docs: reconcile ADR-001 / V2-PLAN to 5 live profile dims | [P] ✅ Done | — |
| [CAR-17](https://linear.app/career-forge-v2/issue/CAR-17) | Must-have enforcement in forge + ≥70% coverage harness | [S] ✅ Done | CAR-8 silence baseline ✅, CAR-15 ✅ |
| [CAR-18](https://linear.app/career-forge-v2/issue/CAR-18) | 16 golden cases + rubric + Yuri spot-check (F2 QA) | [S] ✅ Done | CAR-14…17 ✅ · Yuri #1+#2+#3 GO 2026-08-08 |

**Start order:** CAR-14 ✅ → CAR-15 ✅; CAR-16 ✅ ∥ CAR-32 ✅ → CAR-17 ✅ → CAR-18 ✅.

---

## Phase 3 — ✅ Completed (2026-09-22)

F3a + F3b + F3c shipped. Linear history: [Phase 3a](https://linear.app/career-forge-v2/project/phase-3a-rebrand-landing-pilots-ebc398e30d12) · F3b CAR-28 · F3c CAR-58. [CAR-37](https://linear.app/career-forge-v2/issue/CAR-37) pt-BR left this phase on 2026-09-22 and reopened into V3a on 2026-10-08.

---

## V3 — wayfinding (in progress)

Map: [Career Forge V3](https://linear.app/borderless-coding/issue/LABS01-110). Plan: [V3-PLAN.md](./V3-PLAN.md). Pillars: Continuity email · Sentry · Stripe sell+Portal+dunning email · Video References. Amend 2026-10-08: one forge then USD $7/mo, Career Forge password, and pt-BR marketing + chrome.

[Provision Sentry](https://linear.app/career-forge-v2/issue/CAR-118) **Done** — PR #88. Two projects, DSNs in env, no learner UI. Frontend DSN still needs a GitHub Actions build arg before Labs reports browser errors.

---

## Out of scope (still parked past V3 map unless destination redraws)

SSO beyond platform · NocoDB/Discord · generic OPS dashboard beyond the scoped F3c Operator console · Gate-as-a-Service · Stripe actions in the console · job-RAG in forge · diagnosis hard block · Frame landing · global standalone domain · streaks/badges · Welcome checkout · diagnosis/forge/validation prompts in pt-BR

Hackathon sprint history: [archive/SPRINT-BOARD.md](./archive/SPRINT-BOARD.md)
