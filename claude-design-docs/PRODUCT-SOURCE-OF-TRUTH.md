# PRODUCT SOURCE OF TRUTH — Career Forge

> **Canonical doc for agents.** Read this before any UI work. Update this when the UI paradigm changes.

**Navigation:** [README](./README.md) · [UX-FLOW](./UX-FLOW.md) · [SCREEN-INTENT](./SCREEN-INTENT.md) · [PRODUCT-VISION](./PRODUCT-VISION.md) · [UI-PRINCIPLES](./UI-PRINCIPLES.md) · [BORDERLESS-THEMING](./BORDERLESS-THEMING.md) · [CHECKPOINT](../docs/CHECKPOINT.md)

---

## What this doc is

Single place to resolve conflicts between:

1. **Claude Design prototype** — [`prototype/`](./prototype/) (visual + component reference; **flow may lag** — see UX-FLOW)
2. **Implemented UI** — `apps/frontend/` when it exists (runtime truth for behavior)
3. **Hackathon product goals** — [CHECKPOINT](../docs/CHECKPOINT.md), [handoff context](../docs/handoff_chat_gpt.txt)

Agents compare all three before coding UI. After sessions that change layout, tokens, flows, or component patterns, **update this doc** (and linked docs) so the next agent does not drift.

---

## Canonical UX flow (HAC-21 + HAC-25 + LABS01-251)

```
Bancada at / (public) → account → Goal form → Express or interview rounds → Editable diagnosis → [Generate roadmap] → Forge stream (timeline only) → Animation reveal → Skill map → Study → Validate → Report

Return visit: Início goes on with the active trail · /forges lists them all · new trail from the saved diagnosis · deep-links /share/{token} · /resume/{token} (conflict chooser when local forges ≠ resume owner)
```

**App modes (prototype + target app):**

| Mode | Screens | Chrome |
|------|---------|--------|
| `setup` | Goal (+ recovery gate), `/forges`, `/resume/[token]` (incl. conflict chooser), diagnostic, diagnosis edit, forge, forge complete (+ optional email store), validation | Same studio area as `artifact` (`StudioArea`): one navigation, one page width per screen kind |
| `artifact` | Steady `/roadmap`, `/study`, `/validate`, `/reference?node=&item=`, `/fundamentals/[goalId]`, adaptive recalibration, **`/report`**, **`/share/[token]`** (read-only list, no navigation) | `StudioArea` topbar: brand, Home, My roadmaps, Fundamentals, Report, Coding agent, account menu. On phones the four destinations are a bar at the bottom. Account pages highlight no destination |
| `operator` | `/operator` login + Access/Content desk rooms | Separate Operator identity and shell; role-filtered desk tabs + role-agnostic seat emails; **no** learner or Mentor chrome |

Full screen-by-screen: [UX-FLOW.md](./UX-FLOW.md) · Must-match: [SCREEN-INTENT.md](./SCREEN-INTENT.md)

---

## Source-of-truth hierarchy

When sources conflict, apply this order **unless** an active Linear issue explicitly overrides (scoped to that issue only):

| Priority | Source | Wins when… | Agent action |
|----------|--------|------------|--------------|
| **1** | **Hackathon goals** — [CHECKPOINT](../docs/CHECKPOINT.md) P0 wow features, demo script, out-of-scope | Prototype or code adds scope, weakens AI-as-motor, or breaks 5-min demo | Cut or defer; do not ship |
| **2** | **Screen intent** — [SCREEN-INTENT.md](./SCREEN-INTENT.md) + [UX-FLOW.md](./UX-FLOW.md) | Prototype detail contradicts wow moment or route purpose | Match intent; prototype is reference not law |
| **3** | **Claude Design prototype** — [`prototype/`](./prototype/), [design-tokens.md](./design-tokens.md) | No implemented UI yet, or implementation diverges without documented reason | Tokens/components from prototype; **flow from UX-FLOW** |
| **4** | **Implemented UI** — `apps/frontend/` | Deliberate evolution documented in **Implementation notes** below | Code wins; update docs same session |

### Tie-breakers

- **Copy (PT-BR):** Prototype microcopy wins unless CHECKPOINT/demo script requires different wording.
- **Tokens:** [design-tokens.md](./design-tokens.md) + [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md) win over ad-hoc hex in JSX/CSS. Tailwind theme must map to Borderless tokens (not legacy indigo).
- **Status enum:** `bloqueado | recomendado | em_estudo | validar | aprovado | revisar` — never rename without updating CHECKPOINT + API contracts.
- **Forge SSE:** Backend event names in CHECKPOINT beat prototype mock labels; UI maps events to **timeline-only** stream (no graph during generation).
- **Map:** `/roadmap` is a map of zones (`SkillMap`). Lines come from the real `prerequisites` of each Node. The prototype `skill-graph.jsx` still draws a spine: **code wins**.

---

## Product north star (summary)

Full narrative: [PRODUCT-VISION](./PRODUCT-VISION.md)

**Career Forge** = AI-native learning operating system for career changers entering tech.

| Pillar | One line |
|--------|----------|
| Skill graph | Dynamic model of the professional — not a static checklist |
| Live Roadmap Forge | User *watches* AI build their personal trail (streaming timeline → animation reveal) |
| Mastery validation | Progress only after AI interview proves learning |
| Adaptive planning | Graph reacts to validation outcomes |
| Borderless mentor value | Evidence + gaps for ambassadors, not generic chat |

**Pitch line:** *Without AI it becomes a checklist. With AI it diagnoses, validates, and adapts.*

---

## Theming (Borderless — HAC-23)

**Canonical:** [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md)

Career Forge uses **Borderless Community** visual language within the Borderless ecosystem:

| Aspect | Spec |
|--------|------|
| Palette | Deep purple-black bg, purple nodes, cyan/mint progress, logo purple accent |
| Shell | Fixed sidebar + top search bar + full-width canvas |
| Steady state | Code Breakers–style node canvas — **uniform purple nodes** on artifact canvas; the grade stays in the Node panel |
| Flow | HAC-21 forge → reveal → **HAC-25 artifact mode** (roadmap.sh finished page) |

**Reference images:**

| File | Role |
|------|------|
| [references/borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) | Shell, sidebar, canvas, nodes, connections |
| [references/borderless-logo-brand.png](./references/borderless-logo-brand.png) | Brand colors (mint + purple) |
| [references/roadmap-sh-vertical-ai-tutor.png](./references/roadmap-sh-vertical-ai-tutor.png) | AI sidebar layout only (secondary) |
| [references/roadmap-sh-reference-full.png](./references/roadmap-sh-reference-full.png) | Full roadmap.sh steady-state layout |
| [references/trail-dashboard-polluted-current.png](./references/trail-dashboard-polluted-current.png) | Anti-pattern — cluttered dashboard (pre HAC-25) |
| [references/forge-screen-current.png](./references/forge-screen-current.png) | Forge split layout (approved) + uniform node target |

Prototype plan: [MOCK-PROTOTYPE-PLAN.md](./MOCK-PROTOTYPE-PLAN.md) · Feedback: [UI-SUGGESTIONS-BACKLOG.md](./UI-SUGGESTIONS-BACKLOG.md)

---

## UI principles (summary)

Full spec: [UI-PRINCIPLES](./UI-PRINCIPLES.md) · Theming: [BORDERLESS-THEMING](./BORDERLESS-THEMING.md)

- **Borderless shell** + **canvas roadmap** (Code Breakers reference) + adaptive skill graph (status, mastery %)
- Learner studio: `#0B0A10` with violet `#7C3AED` and Figtree, only inside `[data-area="studio"]` ([ADR-017](../docs/decisions/ADR-017-studio-identity.md)). Welcome, legal and operator pages keep `#121212`. Tokens in [design-tokens.md](./design-tokens.md)
- Portuguese (Brazil) for all user-facing copy
- Premium dev-tool feel — no LMS chrome, no confetti/gamification on product or Welcome UI
- Hero moments: **Forge timeline stream**, **Animation reveal**, **Validation interview + score**
- Steady state: canvas nodes + **optional** AI sidebar (Explain / Test / Chat)

**Primary layout reference:** [borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png)

---

## Screen map (summary)

Full table: [SCREEN-INTENT-MAP.md](./SCREEN-INTENT-MAP.md) · Must-match: [SCREEN-INTENT.md](./SCREEN-INTENT.md)

| Route | Must match | Can evolve in code |
|-------|------------|-------------------|
| `/operator` | Separate Operator OTP; Access/Content tabs filtered by `GET /operator/me`; seat emails without role labels; no learner/Mentor chrome | Access/Content desk bodies in CAR-77/78/79 |
| `/welcome` Marketing (CAR-56→92) | Premium B chrome in `marketing/welcome/`; Start diagnosis→`/`; BASE/PSP included + External USD $7/mo copy (no Stripe on Welcome); no apply/strategy/syllabus modals; Borderless employer logos + real mentors; Unsplash testimonials until CAR-93; indexed; Plus Jakarta Sans on shell only | pt-BR CAR-37; CAR-93 quotes |
| `/welcome/plg` | Product-led (EN); first fold stays on screen; trail/phases/features slide into the remaining viewport; forge HTML mock in hero; split-flap plaque as section titles; before/during/after; dark tokens; not linked from `/welcome` | Visual polish |
| `/welcome/premium-a` | Vite clone A via rewrite; commercial sections intact; `noindex`; not linked; CTAs do not enter `/`. `/welcome/premium-b` → `/welcome` | Retire A later |
| `/legal/privacy` · `/legal/terms` · `/legal/security` | Public Career Forge legal pages (LABS01-142). Welcome footer opens them. `cf_locale` picks en or pt-BR. Terms §6 is the refund text. No cookie banner, cookies page, or vendors page | Copy polish |
| `/` Início | Visitor: the public **`Bench`** with Sign in at the top; Create or Skip asks for the account and then opens the form with her specialization. Signed in without a trail: **`FirstTrail`**, with the bench and her saved diagnosis. With a trail: **`StudioHome`** goes on with the active trail, with mastery and study counted apart, the recommendation, her Roadmaps and the last diagnosis. `/?new=1` (bench) and `/?new=start` (form): **`GoalPicker`** with 4 specializations (hers is preselected), Express or Personalized, objective, experience and hours | Animation, order of the lower columns |
| `/forges` | Artifact list — Open, Rename, **Review sharing** (exact preview + expiry), **Revoke all public links**, Copy resume; optional re-forge from profile CTA | Visual polish |
| `/share/[token]` | Read-only copy frozen at creation, with an expiry; **no** session adopt (API `GET /public/share/{token}`) | Visual polish |
| `/privacy` | Study reminders (off until chosen), public links, résumé data, conversations, export, deletion effects and receipt | Manual review and unresolved retention terms |
| `/account` · `/account/preferences` · `/account/subscription` | The avatar opens the account: plan and quota, links to every account screen, language and sign out. Preferences edit name, objective, experience, hours, and the days and time of a reminder. Subscription shows quota, renewal, price and receipts; Stripe holds card and cancellation ([ADR-018](../docs/decisions/ADR-018-account-reminders-subscription.md)) | — |
| `/resume/[token]` | Consume resume; **conflict chooser** when local forges exist for a different `external_id` (keep local vs switch); else adopt → `/roadmap` | Copy polish |
| `/onboarding` | Chat diagnostic, 4–6 Q feel; short negative answers like "Nothing." are valid evidence | Streaming vs batch API |
| `/onboarding/edit` | **Editable** strengths/gaps/priorities + **"Generate roadmap"**; also entry after profile hydrate (CAR-29 re-forge); when `soft_gated` → **Lean roadmap** warning banner (`soft-gate-warning`) — does **not** block forge | HAC-53: view-first, pencil/trash, dnd-kit reorder, redo diagnosis |
| `/forge` | **Timeline only** — numbered steps, no graph during stream; research rows show formatted summary + official source cards; planner/evaluator artifacts may appear; manual **"View roadmap"** CTA after `graph_ready`; when `soft_gated` → same lean warning at entry (`soft-gate-warning-forge`) | SSE wiring, scroll behavior |
| `/forge/complete` | Stream items fly into vertical layout; resume link **copy once**; **optional email store** (no send) | Motion implementation |
| `/roadmap` | **Skill map** steady state: numbered stages that fold, Nodes in one stage do not depend on each other, connectors from real prerequisites. The page title is the trail. Beside the map, the panel of the selected Node, with the only filled button | Zoom |
| `/reference?node=&item=` | CAR-85/86 in-product viewer for one Node Reference: Node title + same `done` checkbox + siblings; source card by default; allowlist-only iframe after host evidence; primary source-site escape hatch; the way back goes to Study or to the Node on the map; never raw `?url=` or `/learn` | Add host-specific preview adapters only after successful embed proof |
| `/learn/[skillId]` | LABS01-222: the address does not present the skill lesson. It leaves for the Roadmap. A Node does not link to it | — |
| `/fundamentals/[goalId]` | LABS01-221 published Goals on the left, in catalog order. Inside a Roadmap the entry opens that Roadmap's Goal; on the forges list and any other signed-in screen it opens the first published guide. Opening another Goal does not change the Roadmap. English and pt-BR. Email identity. Not Welcome. Not the paywall | — |
| `/validate?node=` | Choice of mock interview (practice), technical interview or practical challenge (official, cutoff 70); ScoreRing + grade by criterion | Voice, timer — out of MVP |
| `/roadmap` (adaptive) | Roadmap state change + mentor/AI context | Drawer vs sidebar |
| `/report` | **Mentor evidence report** — human **Goal** (career goal label, not `goal_id` slug) + human topic titles; structured summary per validation (gaps / correct answers / next step bullets); score header; entry via **Report** in the navigation | Export PDF, mentor filters |

Prototype entry: [`prototype/index.html`](./prototype/index.html) or [`prototype/README.md`](./prototype/README.md) — run `python3 -m http.server 8765` in `prototype/` → `http://localhost:8765/`

---

## Linked reference files

| File | Role |
|------|------|
| [UX-FLOW.md](./UX-FLOW.md) | Canonical flow + old vs new |
| [SCREEN-INTENT.md](./SCREEN-INTENT.md) | Per-screen must-match |
| [design-tokens.md](./design-tokens.md) | Color, type, status pills, spacing (Borderless) |
| [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md) | Canonical Borderless visual language |
| [MOCK-PROTOTYPE-PLAN.md](./MOCK-PROTOTYPE-PLAN.md) | HTML prototype evolution phases |
| [UI-SUGGESTIONS-BACKLOG.md](./UI-SUGGESTIONS-BACKLOG.md) | User UI feedback backlog |
| [references/borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) | Shell + canvas + nodes (primary) |
| [references/borderless-logo-brand.png](./references/borderless-logo-brand.png) | Brand colors |
| [references/roadmap-sh-vertical-ai-tutor.png](./references/roadmap-sh-vertical-ai-tutor.png) | AI sidebar layout (secondary) |
| [prototype/](./prototype/) | Component/token reference (flow may lag) |
| [docs/CHECKPOINT.md](../docs/CHECKPOINT.md) | Stack, wow features, demo script, scope |
| [docs/stack-and-roadmap-forge.md](../docs/stack-and-roadmap-forge.md) | Forge SSE + LangGraph spec |

---

## Implementation notes (living)

*Update this section when `apps/frontend/` diverges from docs on purpose.*

| Topic | Docs (HAC-21) | Prototype (legacy) | Implemented | Decision | Date |
|-------|-----------------|-------------------|-------------|----------|------|
| Diagnosis answer validation | Pill rounds accept meaningful short answers | Prototype did not define min length | `MIN_ANSWER_LENGTH=1`; disabled button has visible disabled state | **Code + backend contract win** — "Nothing." is valid evidence | 2026-05-27 |
| Post-diagnosis | Editable `/onboarding/edit` | Read-only `/onboarding/result` | HAC-53 shipped — view-first edit, dnd-kit priorities, sessionStorage | **Docs + code aligned** | HAC-53 |
| Forge during stream | Timeline only, no graph | Split timeline + graph skeleton | Implemented | **Docs win** — timeline-only wow | HAC-18 |
| Steady state | Vertical roadmap + optional AI sidebar | Skill graph dashboard | Implemented (HAC-9) | **Docs win** — roadmap.sh layout | HAC-9 |
| Reveal | Items fly into vertical layout | Graph panel reveal | Implemented | **Docs win** | HAC-18 |
| Monorepo UI | Full flow per UX-FLOW | Old hash routes in HTML | Mostly implemented | HAC-52 API done (`/diagnosis/confirm`, forge loads profile); **HAC-57** wires confirm button | HAC-52 |
| Forge research + evaluation | Timeline-only stream with `artifact_found` rows | Mock artifacts without live sources | HAC-54 — OpenAI native `web_search` citations, planner artifact, evaluator verdict, paced instant steps, then manual **View roadmap** CTA | **Code + docs aligned** — no third-party search adapter | HAC-54 |
| Generated roadmap details | Drawer can show references/outcomes | Prototype lacks generated StudyPlan fields | HAC-55 — dynamic nodes reload from backend with `tasks[]` and `references[]` | **Code wins** — richer graph data | HAC-55 |
| Study checklist | Optional read/practice tracking | Prototype has no per-item progress | Ticked in `/study` (`checklist-task-{id}`, `checklist-reference-{id}`); `PATCH /roadmap/nodes/{node_id}/checklist` persists it per Roadmap. The map shows only the count | **Code wins** — study aid only; it never gives mastery | 2026-12-27 |
| Node Reference access | Drawer opens external host in a new tab | Prototype has no Reference viewer | **CAR-85/86/89/90** — `/reference?node=&item=` under Email identity; source card default; live learner allowlist GET controls the sandboxed iframe; revoke restores the card without deploy; sibling switcher, same checklist command; return to `/roadmap?node=` | **ADR-007 amendment + code win** — no blank refused frame; opening is not `done`; no backend probe/proxy/ingest; the Reference viewer is not the skill lesson | 2026-08-25 |
| Canonical skill content | Not in prototype | Prototype has no `/learn` | **LABS01-222** — a Node does not offer the skill lesson. Opening `/learn/{skill_id}` does not present it and leaves for the Roadmap. Validate mastery stays on the Node | **ADR-010** — the guide replaces that lesson | 2026-11-22 |
| Fundamentals | Not in prototype | Prototype has no Goal guide | **LABS01-221** — published Goals in catalog order; a Roadmap opens that Roadmap's Goal and every other signed-in screen opens the first published guide; choosing another Goal leaves the Roadmap; English and pt-BR; YouTube in the body plays in the page; a missing edition shows the other language; no paywall; Welcome has no entry. Chapter `\[...\]` and `\(...\)` render as formulas | **ADR-010** — one reading per Goal. The skill lesson has left | 2026-12-29 |
| Canvas study progress | Progress only in drawer | Prototype has no card progress | **`ChecklistProgress`** + **`checklist-progress-stats.ts`** — `getChecklistProgress` per topic; `getTrailChecklistProgressPct` item-pools for page-intro ring; each map tile shows `x/y` beside its state when `checklist_total > 0`; mastery stays in the panel | **Code wins** — at-a-glance study tracking, not mastery on canvas | 2026-05-30 |
| Node panel | Detail beside the map | Card shows description; drawer lists status/mastery | **NodeDrawer** — a panel beside the map on desktop and a sheet on phones; state, description, what it needs, study progress, gaps of the last attempt, **Open module** and **Validate mastery**. No activity or reference list; Escape closes the sheet and focus returns to the tile | **L2 prototype** | 2026-12-27 |
| Learner studio (LABS01-251) | L2 Borderless prototype | N/A | **`StudioArea`**, **`StudioTopbar`**, **`AccountLink`**, **`SplitPage`**, **`PageHeading`**, **`StudioArt`**, **`Bench`**, `studio.css`, `studio-screens.css`. Not taken from the prototype: demo accounts, grades, replies, charges and test controls; other connected devices; how she prefers to learn | **L2 prototype** for composition, code for data — [ADR-017](../docs/decisions/ADR-017-studio-identity.md), [ADR-018](../docs/decisions/ADR-018-account-reminders-subscription.md) |
| Skill map (LABS01-251) | Spine with dashed branches (`prototype/skill-graph.jsx`) | Graph with curved edges | **`SkillMap`** and `lib/roadmap-map.ts`: levels come from `prerequisites`; each tile says what it needs, so phones and screen readers do not depend on the lines. On a wide screen the words show only on blocked Nodes ([ADR-017](../docs/decisions/ADR-017-studio-identity.md) §5); replaces `VerticalSpine` | **Code wins** |
| Official assessments (LABS01-251) | One interview per Node | Mock and validation looked alike | **`AssessmentChooser`**, **`CriteriaList`**, **`InlineConfirm`** and **`useNodeStatusLabel`**; `/validate?node=&mode=&roadmap=`; recommendation panel beside the map; `/report` tells study from mastery | **[ADR-013](../docs/decisions/ADR-013-official-assessments-per-roadmap.md)** | 2026-12-26 |
| Study and assistants (LABS01-251) | Drawer only | Tutor and Mentor were separate drawers | **`/study?node=&roadmap=&section=`**, **`EvidencePanel`**, **`AssistantDrawer`** with a Tutor / Mentor switch and hint, example or commented solution; `roadmap-resume` and `open-mentor` on the map page; the Node panel offers **Open module**, then **Validate mastery** | **[ADR-014](../docs/decisions/ADR-014-study-and-assistance.md)** | 2026-12-26 |
| Express diagnosis (LABS01-251) | Not in prototype before L2 | Interview only | **`GoalPicker`** asks Express or Personalized; **`ExperienceFields`**; **`EditableDiagnosis`** also corrects objective, experience and hours | **[ADR-016](../docs/decisions/ADR-016-express-diagnosis.md)** |
| Privacy and data (LABS01-251) | Not in prototype | Prototype has no privacy page | **`/privacy`** in sections (**`PrivacySection`**); **`ConfirmAction`** and **`InlineConfirm`** ask in place; **`SensitiveNotice`** before evidence leaves; **`CvSignalList`** on `/privacy` and `/onboarding/edit`; **`SharedCopy`** shows the reviewed content. An open page rechecks revocation and a completed deletion leaves only its receipt on the privacy page | **[ADR-015](../docs/decisions/ADR-015-learner-data-control.md)** | 2026-12-26 |
| Mentor evidence report | Dense paragraph `mentor_summary`; slug as headline; raw `goal_id` as Goal | N/A | **`/report`** — `MentorReportView`: `formatGoalForDisplay` + backend `_resolve_goal_display` (slug `rag-engineer` → `Production RAG & Advanced Retrieval`; human strings pass through); `formatNodeTitleForDisplay` for topics; structured **Mentor summary** — gaps / correct answers / next step bullets; legacy `mentor_summary` split when structured fields empty; list-shaped StudyPlan evidence on backend | **Code wins** — mentor scan UX | 2026-07-21 |
| Goal picker catalog (CAR-5) | Hackathon goals (fullstack / data / ai-ml / web3); some "Coming soon" | Prototype still has legacy ids | **`CAREER_GOALS`**: `rag-engineer`, `agent-engineer`, `llm-evals`, `fine-tuning` — all `active: true`; default selection `rag-engineer`; titles match track catalog seeds | **Code wins** — v2 LLM tracks; prototype goal list lags | 2026-07-22 |
| Forge events | Mock `FORGE_SCRIPT` | SSE from FastAPI (HAC-18) | SSE wired | Map SSE to timeline UI only | HAC-18 |
| Prod persistence | Postgres diagnosis + graph runs | InMemory stores | HAC-58 — auto postgres when ENV=production | **Code wins** | HAC-58 |
| Deploy badge (global footer) | Not in prototype | N/A | Fixed bottom strip on all routes — `DeployBadge` in root layout (`z-auto`, not `z-50`) so `NodeDrawer` / `AssistantDrawer` (`z-40` backdrop, `z-50` panel) paint above; `local dev` when `NEXT_PUBLIC_BUILD_*` unset; prod `deploy {sha} · {time}`; health dot polls `GET /health` | **Code wins** — operational debug chrome below modals; not pitch UX | 2026-05-28 |
| Forge recovery (CAR-27 / ADR-003) | Not in prototype | N/A | **`LandingRecoveryGate`** on `/` when `GET /me/forges` ≥1: Continue / View all / New forge (`data-screen="landing-recovery"`); `/forges` list; app deep-links `/share/[token]` + `/resume/[token]`; API under **`/public/share`** + **`/public/resume`**; forge complete resume copy-once. MVP English copy on recovery surfaces (full EN cutover = CAR-16) | **Code wins** — base recovery | 2026-08-01 |
| Forge recovery Slice 2 (CAR-29) | Not in prototype | N/A | Rich **`/forges`**: Rename (`PATCH /me/forges/{id}`), **Revoke share**, re-forge CTA; **`/resume/[token]`** conflict chooser (`resume-conflict` / keep local / switch) before `adoptSession` when local forges ≠ resume owner; forge complete **optional email** store (`PATCH /me/email`, no SMTP); **`GET /me/profile`** + `hydrateOnboardingFromProfile` → `/onboarding/edit` or `startForgeRunFromProfile`; landing CTA **Forge again from last diagnosis** when profile has diagnosis (also empty-artifact + diagnosis gate → Welcome back / New from scratch) | **Code wins** — Slice 2 recovery polish; Borderless send = CAR-28 | 2026-08-01 |
| Soft gate warning (CAR-15) | Not in prototype | N/A | **`SoftGateWarningBanner`** — copy + status only (`soft_gated` / `soft_gate_warning` from API); shown on `/onboarding/edit` (`soft-gate-warning`) and `/forge` entry (`soft-gate-warning-forge`); **does not block** Generate roadmap / forge stream; lean prune is BE-only (same GraphExecutor path). No new layout/tokens/routes | **Code wins** — F2 soft gate; cutoff retune CAR-18 | 2026-08-03 |
| Rebrand tokens + logo (CAR-34) | Lucide `Axe` + purple-black `#0D0B14` / `#7C3AED` / `#2DD4BF` | N/A | Global tokens `#121212` / `#5316CC` / `#2DEBB1` (official site logo mint; `#44D5AD` retired); `public/brand/` + **`BrandMark`** on artifact topbar; favicon via `metadata.icons`; no layout rewrite; marketing chrome = CAR-35 | **Code + brand kit win** | 2026-08-12 |
| Marketing `/welcome` (CAR-35→56) | Not in prototype | Vite Premium B | Route **`/welcome`**: commercial B via `marketing/welcome/` (CAR-56); Start diagnosis→`/`; pricing/apply scenery; fake proof until CAR-53; waitlist/checkout not runtime; `/welcome/premium-b` redirects → `/welcome`; pt-BR → CAR-37; intent [waitlist-checkout-intent.md](../docs/product/waitlist-checkout-intent.md) | **Grill + code win (CAR-56)** | 2026-08-22 |
| Welcome honesty (CAR-92) | Not in prototype | Vite B fakes | Next `marketing/welcome/` only: bar BASE/PSP included (CAR-91); Hero/SocialProof/Mentors/Pricing/ROI/CTA/Footer/FAQ honest; modals+confetti removed; testimonials Unsplash until CAR-93; USD $7/mo copy not checkout | **Grill lock CAR-53 + code win (CAR-92)** | 2026-08-25 |
| `/welcome` motion (CAR-38) | Not in prototype | N/A | Historical lean CSS motion on prior WelcomeLanding; PLG keeps `ScrollReveal` / `welcome-motion`. Canonical Welcome now uses B CSS motion (no ScrollReveal) | **Superseded for `/welcome` by CAR-56** | 2026-08-14 |
| `/welcome/plg` | Not in prototype | N/A | EN product-led exploration; default `/welcome` unchanged and unlinked; same CTA → `/`; no price/email/fake proof; hero HTML/CSS forge mock (`ForgeProductMock`); **first fold stays in the viewport**; trail / phases / features **slide into** the remaining viewport (`PlgStackScroll` wheel lock); split-flap plaque (`PlgScrollPlaque`) follows active step; wheel releases to final CTA. Editorial + offer explorations discarded. | **Grill + code win** | 2026-08-18 |
| Premium landings A/B (CAR-41→52) | Not in prototype | Vite `premium-landings/{a,b}/` | A remains rewrite HTML `noindex` preview. B ported to `/welcome` (CAR-56); `b.html` deleted; Vite `b/` frozen; `make premium-landings` builds A only | **CAR-56 cutover** | 2026-08-22 |
| Operator console desks (CAR-76/78/79/88/90/139) | Not in learner prototype | Keeper stub = desk rooms (CAR-67 variant A) | `/operator` in the same Next app: separate OTP gate; role-filtered Access/Content rooms; Access has the Provider switch (Direct provider when nothing is stored; last writer only), cost, pilot emails, and learner grants; Content exposes catalog metadata plus a live Reference host proof queue (pending grouped hosts → sandbox preview + explicit confirmation → liberate; liberated → revoke); no learner identity in queue, ID minting, or markdown editor | **Linear F3c + CAR-90 + CAR-139 spec and code win** | 2026-10-12 |
| IdentityGate password (CAR-106) | Not in prototype | Platform sign-in layout (not a clone) | Overlay on product routes: email+password → CF `POST /auth/signin`; product topbar shares `LearnerTopbarActions` with setup and artifact (`BrandLockup` 28px + locale + quiet Back to Welcome) over Welcome-hero backdrop (OTP/pilot share the same shell). Below 1024px that cluster opens from the Account menu, above the card. Signup modal then Borderless `_blank`; no OAuth; no `/sign-in` route | **Grill 2026-09-11 + code win** | 2026-12-05 |

---

## Agent workflow — before UI work

1. Read this file → [UX-FLOW](./UX-FLOW.md) → [SCREEN-INTENT](./SCREEN-INTENT.md) → [BORDERLESS-THEMING](./BORDERLESS-THEMING.md) → [UI-PRINCIPLES](./UI-PRINCIPLES.md)
2. Open [references/borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) for steady-state shell + canvas
3. Open prototype via [`prototype/README.md`](./prototype/README.md) (`http://localhost:8765/`) for tokens/components
4. Read [CHECKPOINT](../docs/CHECKPOINT.md) for P0 scope
5. If `apps/frontend/` exists, diff against SCREEN-INTENT — do not blindly diff pixels

## Agent workflow — after UI paradigm change

Update when any of: new shared component pattern, layout shift, token change, new/changed route flow, status UX change.

1. Edit **Implementation notes** table above
2. Update [UX-FLOW.md](./UX-FLOW.md) + [SCREEN-INTENT.md](./SCREEN-INTENT.md) + [SCREEN-INTENT-MAP.md](./SCREEN-INTENT-MAP.md)
3. Update [design-tokens.md](./design-tokens.md) + [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md) if tokens/theming changed
4. Mention doc updates in commit/PR summary

Rule: [.cursor/rules/ui-product-sync.mdc](../.cursor/rules/ui-product-sync.mdc) · Skill: [.cursor/skills/ui-product-sync/SKILL.md](../.cursor/skills/ui-product-sync/SKILL.md)

---

*Last updated: 2026-08-03 — CAR-15 ui-product-sync: SoftGateWarningBanner on diagnosis edit + forge entry*
