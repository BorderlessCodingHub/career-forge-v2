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

## Canonical UX flow (HAC-21 + HAC-25)

```
Goal → Onboarding pill rounds → Editable diagnosis → [Generate roadmap] → Forge stream (timeline only) → Animation reveal → Vertical roadmap (artifact mode)

Return visit (CAR-27/29): landing Continue / View all (/forges) / New forge · optional **Forge again from last diagnosis** · deep-links /share/{token} · /resume/{token} (conflict chooser when local forges ≠ resume owner)
```

**App modes (prototype + target app):**

| Mode | Screens | Chrome |
|------|---------|--------|
| `setup` | Goal (+ recovery gate), `/forges`, `/resume/[token]` (incl. conflict chooser), diagnostic, diagnosis edit, forge, forge complete (+ optional email store), validation | Onboarding stepper (01–07) optional/minimal; recovery surfaces = centered columns, no `ArtifactShell` |
| `artifact` | Steady `/roadmap`, `/reference?node=&item=`, adaptive recalibration, **`/report`**, **`/share/[token]`** (read-only list, no shell) | Steady roadmap/`/reference`/`/report`: `ArtifactShell` topbar — logo and trail name on the left; `mentor-report-link` is the only filled action; Fundamentals, Coding agent, and Feedback are text; locale, Privacy, and sign out sit after a divider; page intro = subtitle + optional `trail-progress-ring`; spine + solid `roadmap-connector-{id}` lines; **no** stepper / progress sidebar |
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
- **Artifact spine connectors:** Shipped Next.js uses **solid** 2px status-colored `roadmap-connector-{id}` lines; prototype `skill-graph.jsx` still uses dashed SVG branches — **code wins** until prototype Phase 2 catches up.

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
| Steady state | Code Breakers–style node canvas — **uniform purple nodes** on artifact canvas; status in node drawer |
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
- Flat dark aesthetic (`#121212`) — tokens in [design-tokens.md](./design-tokens.md)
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
| `/` Goal picker / recovery | Hero + **4** LLM track cards + motivation; if ≥1 forge artifact → **Continue** / **View all** / **New forge**; if saved diagnosis → **Forge again from last diagnosis** (`landing-recovery`) | Animation library, form validation UX |
| `/forges` | Artifact list — Open, Rename, **Review sharing** (exact preview + expiry), **Revoke all public links**, Copy resume; optional re-forge from profile CTA | Visual polish |
| `/share/[token]` | Read-only copy frozen at creation, with an expiry; **no** session adopt (API `GET /public/share/{token}`) | Visual polish |
| `/privacy` | Study reminders (off until chosen), public links, résumé data, conversations, export, account deletion with its effects | Automatic erasure; terms not set yet |
| `/resume/[token]` | Consume resume; **conflict chooser** when local forges exist for a different `external_id` (keep local vs switch); else adopt → `/roadmap` | Copy polish |
| `/onboarding` | Chat diagnostic, 4–6 Q feel; short negative answers like "Nothing." are valid evidence | Streaming vs batch API |
| `/onboarding/edit` | **Editable** strengths/gaps/priorities + **"Generate roadmap"**; also entry after profile hydrate (CAR-29 re-forge); when `soft_gated` → **Lean roadmap** warning banner (`soft-gate-warning`) — does **not** block forge | HAC-53: view-first, pencil/trash, dnd-kit reorder, redo diagnosis |
| `/forge` | **Timeline only** — numbered steps, no graph during stream; research rows show formatted summary + official source cards; planner/evaluator artifacts may appear; manual **"View roadmap"** CTA after `graph_ready`; when `soft_gated` → same lean warning at entry (`soft-gate-warning-forge`) | SSE wiring, scroll behavior |
| `/forge/complete` | Stream items fly into vertical layout; resume link **copy once**; **optional email store** (no send) | Motion implementation |
| `/roadmap` | **Vertical roadmap** steady state; track name on the **left** of the artifact topbar, beside the logo; `mentor-report-link` is the filled action on the right; page intro (`pt-6`) = subtitle + centered **`trail-progress-ring`** when checklist items exist; spine nodes alternate left/right with solid **`roadmap-connector-{id}`** lines to spine dot; canvas compact study progress; drawer accordions + sticky validate CTA | Node detail panel, full AI sidebar (P2) |
| `/reference?node=&item=` | CAR-85/86 in-product viewer for one Node Reference: Node title + same `done` checkbox + siblings; source card by default; allowlist-only iframe after host evidence; primary source-site escape hatch; CTA restores Node drawer; never raw `?url=` or `/learn` | Add host-specific preview adapters only after successful embed proof |
| `/learn/[skillId]` | LABS01-222: the address does not present the skill lesson. It leaves for the Roadmap. A Node does not link to it | — |
| `/fundamentals/[goalId]` | LABS01-221 published Goals on the left, in catalog order. Inside a Roadmap the entry opens that Roadmap's Goal; on the forges list and any other signed-in screen it opens the first published guide. Opening another Goal does not change the Roadmap. English and pt-BR. Email identity. Not Welcome. Not the paywall | — |
| `/validate?node=` | Choice of mock interview (practice), technical interview or practical challenge (official, cutoff 70); ScoreRing + grade by criterion | Voice, timer — out of MVP |
| `/roadmap` (adaptive) | Roadmap state change + mentor/AI context | Drawer vs sidebar |
| `/report` | **Mentor evidence report** — human **Goal** (career goal label, not `goal_id` slug) + human topic titles; structured summary per validation (gaps / correct answers / next step bullets); score header; entry via topbar `mentor-report-link` | Export PDF, mentor filters |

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
| Drawer study checklist | Optional read/practice tracking | Prototype has no per-item progress | **HAC-63** — `NodeDrawer`: checkboxes (`checklist-task-{id}`, `checklist-reference-{id}`), progress block (`node-checklist-progress`, `checklist-non-blocking-copy`), mint bar; `PATCH /roadmap/nodes/{node_id}/checklist` persists `checklist_progress` JSONB per user+node; ticks are saved in `?adaptive=1` too | **Code wins** — study aid only; `validate-node-cta` unchanged | 2026-05-28 |
| Node Reference access | Drawer opens external host in a new tab | Prototype has no Reference viewer | **CAR-85/86/89/90** — `/reference?node=&item=` under Email identity; source card default; live learner allowlist GET controls the sandboxed iframe; revoke restores the card without deploy; sibling switcher, same checklist command; return to `/roadmap?node=` | **ADR-007 amendment + code win** — no blank refused frame; opening is not `done`; no backend probe/proxy/ingest; the Reference viewer is not the skill lesson | 2026-08-25 |
| Canonical skill content | Not in prototype | Prototype has no `/learn` | **LABS01-222** — a Node does not offer the skill lesson. Opening `/learn/{skill_id}` does not present it and leaves for the Roadmap. Validate mastery stays on the Node | **ADR-010** — the guide replaces that lesson | 2026-11-22 |
| Fundamentals | Not in prototype | Prototype has no Goal guide | **LABS01-221** — published Goals in catalog order; a Roadmap opens that Roadmap's Goal and every other signed-in screen opens the first published guide; choosing another Goal leaves the Roadmap; English and pt-BR; YouTube in the body plays in the page; a missing edition shows the other language; no paywall; Welcome has no entry | **ADR-010** — one reading per Goal. The skill lesson has left | 2026-11-22 |
| Canvas study progress | Progress only in drawer | Prototype has no card progress | **`ChecklistProgress`** + **`checklist-progress-stats.ts`** — `getChecklistProgress` per topic; `getTrailChecklistProgressPct` item-pools for page-intro ring; card shows `roadmap-node-{id}-checklist-progress` with `x/y` + thin mint bar when `checklist_total > 0`; mastery % stays drawer-only | **Code wins** — at-a-glance study tracking, not mastery on canvas | 2026-05-30 |
| Node drawer layout | Drawer repeats title + long description; muted `slideover-close` | Card shows description; drawer lists status/mastery | **NodeDrawer** — header title only; `description` callout in drawer when no knowledge gaps (otherwise gaps block); header **✕** = red dismiss icon (`h-9 w-9`, `text-red-400`, hover/focus `red-900/60`, `aria-label="Fechar detalhes"`); Escape closes + focus returns to card; collapsible sections default open (outcomes, tasks, refs; user can collapse via header toggle); optional tutor row; sticky `validate-node-cta` footer — **no** in-drawer mentor chat row | **Code wins** — less redundancy; dismiss reads as exit/destructive, not neutral chrome | 2026-05-30 |
| Artifact roadmap chrome | Centered page `<h1>` + inline mentor card | Topbar track name + actions | **`ArtifactShell`** topbar (`artifact-topbar`): trail name is the title on the left, beside the logo; `mentor-report-link` is the only filled button (`bg-accent`, `FileText`); Fundamentals, Coding agent, and Feedback are quiet text; locale, Privacy, and sign out follow a divider (no ring in topbar). On artifact routes, which also carry the mentor report, the cluster collapses below 1280px. Below that width the brand stays, the trail title stays and truncates, and one quiet Account menu button opens that cluster. Mentor report stays the only filled action, inside the menu. Prototype verdict A, branch `prototype/artifact-header`. **`TrailProgressRing`** (`trail-progress-ring`, ~44px, mint stroke) stays centered in the **page intro** below the subtitle when checklist items exist — `getTrailChecklistProgressPct` item-pooled; label **Study progress**; adaptive view (`?adaptive=1`) = subtitle + highlighted spine node only — **no** `MissionBanner` on canvas; without session → silent server fallback | **Code wins** — trail is the header title; progress stays on the canvas intro | 2026-12-05 |
| Spine card connectors | Dashed SVG branches (`prototype/skill-graph.jsx`) | Dashed grey graph edges (Code Breakers ref) | **`VerticalSpine`** / **`VerticalSpineSkeleton`**: 3-zone flex row — card + solid **`roadmap-connector-{id}`** (2px, `min-w-6 max-w-[120px]`) + spine dot; colors: `bg-border` default, `bg-warning` when `revisar`, `bg-accent-mint` when selected; skeleton connector stubs match loaded layout; `scrollIntoView` on select; selected dot mint glow | **Code wins** — solid status-colored branches on vertical artifact canvas | 2026-05-30 |
| Official assessments (LABS01-251) | One interview per Node | Mock and validation looked alike | **`AssessmentChooser`**, **`CriteriaList`**, **`InlineConfirm`** and **`useNodeStatusLabel`**; `/validate?node=&mode=&roadmap=`; recommendation card above the spine; `/report` tells study from mastery | **[ADR-013](../docs/decisions/ADR-013-official-assessments-per-roadmap.md)** | 2026-12-26 |
| Study and assistants (LABS01-251) | Drawer only | Tutor and Mentor were separate drawers | **`/study?node=&roadmap=&section=`**, **`EvidencePanel`**, **`AssistantDrawer`** with a Tutor / Mentor switch and hint, example or commented solution; `roadmap-resume` and `open-mentor` above the spine; the node drawer footer is **Study this skill**, then **Practice or validate** | **[ADR-014](../docs/decisions/ADR-014-study-and-assistance.md)** | 2026-12-26 |
| Privacy and data (LABS01-251) | Not in prototype | Prototype has no privacy page | **`/privacy`** in sections (**`PrivacySection`**); **`ConfirmAction`** and **`InlineConfirm`** ask in place; **`SensitiveNotice`** before evidence leaves; **`CvSignalList`** on `/privacy` and `/onboarding/edit`; **`SharedCopy`** is both the preview and the public page | **[ADR-015](../docs/decisions/ADR-015-learner-data-control.md)** | 2026-12-26 |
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
