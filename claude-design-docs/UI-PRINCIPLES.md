# UI Principles — Career Forge

> How the product should *feel*. Tokens: [design-tokens.md](./design-tokens.md) · **Borderless:** [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md) · Prototype: [`prototype/`](./prototype/)

---

## Visual DNA

### Borderless Community (primary — HAC-23)

Career Forge lives inside the **Borderless** ecosystem. Steady-state UI should match the Code Breakers dashboard mood: deep purple-black canvas, fixed sidebar, top search bar, node-based roadmap on a dot grid.

| Element | Rule |
|---------|------|
| Background | `#121212` flat dark — not navy `#0B0F19` |
| Nodes | Brand purple cards `#5316CC` with mint progress `#2DEBB1` |
| Accent | Logo purple `#5316CC` — CTAs, active nav pill |
| Connections | Code Breakers graph ref: dashed grey lines with arrowheads; **artifact vertical spine (shipped):** solid 2px status-colored card↔dot connectors (`roadmap-connector-{id}`) |
| Canvas | Dot grid; zoom controls bottom-left; minimap bottom-right |

**References:** [borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) · [borderless-logo-brand.png](./references/borderless-logo-brand.png)

Full token table + component specs: [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md)

### roadmap.sh minimalism (layout baseline)

- Calm dark canvas, generous whitespace, clear hierarchy
- One primary action per screen
- Dev-friendly — feels like a tool, not a course marketplace
- Reference mood: [roadmap.sh](https://roadmap.sh) backend beginner — **layout inspiration only**

### Goal picker — minimal first screen (HAC-24)

- **Layout:** Narrow column (~560px), no centered hero block
- **Cards:** Text-only row buttons — title + "Coming soon" for disabled tracks
- **No chrome:** Skip icons, domain counts, sprout meta, sparkles footer
- **Motivation:** Single textarea + inline char count; CTA right-aligned
- **Typography:** 32px headline (not 44px); step label in mono uppercase

### Onboarding diagnostic — pill rounds (HAC-24)

- **Not chat bubbles** — batch 2 questions per round in pill cards
- Each pill: tag label + prompt + textarea
- 3 rounds: seniority/context → stack/domain → gaps mapping
- Sidebar shows a live "What the AI is mapping" checklist

### Steady-state roadmap canvas (HAC-21 + Borderless + HAC-24)

- **Code Breakers–style canvas** — purple rounded topic nodes, progress bar at bottom, dashed dependency lines
- **Vertical spine layout (HAC-24)** — central spine, nodes alternate left/right, **solid horizontal branch connectors** card ↔ dot (status-colored), category headers on spine
- Layout combines roadmap.sh spine with Borderless node styling
- Each node: title, status pill, mastery % / progress bar when known
- Locked nodes dimmed; current focus highlighted (purple glow + mint accent)
- Roadmap is the **hero** on `/roadmap` — full canvas area inside Borderless app shell
- **Optional AI sidebar** (Explain, Test knowledge, Chat) — right panel inside shell; user opens when needed

References: [borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) (colors + shell) · [roadmap-sh-vertical-ai-tutor.png](./references/roadmap-sh-vertical-ai-tutor.png) (AI sidebar layout only)

### What we are NOT

- Generic LMS (progress bars everywhere, module cards)
- Gamification (confetti, XP, streaks, leaderboards)
- ChatGPT clone (full-screen chat with no graph context)
- roadmap.sh 1:1 clone (no adaptive states, no forge, no validation)

---

## Dark dev aesthetic (Borderless)

| Element | Rule |
|---------|------|
| Background | Flat dark `#121212` — Borderless marketing base |
| Surfaces | Layered: surface → surface-elevated; nodes use `surface-node` purple |
| Accent | Purple `#5316CC` — CTAs, active nav; mint `#2DEBB1` — progress, evidence |
| Semantic | Green mastery, amber review, mint evidence, slate locked |
| Typography | Inter/Geist sans; JetBrains Mono for timeline/scores/code |
| Motion | Subtle — fade-in timeline items, canvas reveal; no bounce/confetti |

Full token table: [design-tokens.md](./design-tokens.md) · [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md) · CSS: [`prototype/styles.css`](./prototype/styles.css)

---

## Borderless app shell

| Region | Rule |
|--------|------|
| **Sidebar** | Fixed left ~240px; BORDERLESS logo; nav list; active item = solid purple pill |
| **Top bar** | Search (⌘K hint), calendar/utilities, sign out — above canvas |
| **Main canvas** | Dot grid background; roadmap nodes; pan/zoom |
| **Floating controls** | Zoom +/- and fit — bottom-left of canvas |
| **Minimap** | Small roadmap preview — bottom-right |
| **Forge stream** | Timeline in content area; **no canvas nodes** until reveal |
| **AI panel** | Optional right sidebar inside shell — not full-page chat |

Prototype evolution: [MOCK-PROTOTYPE-PLAN.md](./MOCK-PROTOTYPE-PLAN.md) · User feedback: [UI-SUGGESTIONS-BACKLOG.md](./UI-SUGGESTIONS-BACKLOG.md)

---

## Language

- **All user-facing copy: Portuguese (Brazil)**
- Tone: confident, direct, supportive — not corporate, not childish
- Prefer evidence language: *"evidence of learning"*, *"validate mastery"*, *"next mission"*
- Error/empty states in PT-BR with actionable next step

Agent-facing docs and code comments: English OK.

---

## Component patterns (prototype → Next.js)

Reuse names from [`prototype/components.jsx`](./prototype/components.jsx):

| Component | Use |
|-----------|-----|
| `SkillNodeCard` | Graph nodes + detail panel |
| `StatusPill` | All six status enums |
| `ScoreRing` | Validation result 0–100 |
| `ForgeTimelineItem` | reasoning / artifact / decision rows |
| `ChatBubble` | Onboarding + mentor |
| `PrimaryButton` / `GhostButton` | Actions |
| `LandingRecoveryGate` | CAR-27/29 — `/` return-visit gate; Continue / View all / New forge; **Forge again from last diagnosis** when `GET /me/profile` has diagnosis; empty+diagnosis gate; falls open to `GoalPicker` when empty or API error |
| `WelcomeShell` + `marketing/welcome/` | CAR-56/92 — `/welcome` Premium B honesty pass; Start diagnosis→`/`; no scenery modals or confetti; pt-BR CAR-37; footer opens `/legal/*` |
| `LegalDocument` | LABS01-142 — public `/legal/privacy`, `/legal/terms`, `/legal/security` in `cf_locale` |
| `PlgLanding` | Exploration at `/welcome/plg` — EN product-led; CTA→`/`; not linked from default `/welcome` |
| Premium A HTML | CAR-41 bake-off — `/welcome/premium-a` static rewrite; **not** Next components; not linked; not the funnel. B → `/welcome` |
| `PlgStackScroll` | PLG first fold stays in view; trail / phases / features slide into the remaining viewport on wheel/touch |
| `TrailProductMock` | PLG audience section — static HTML/CSS vertical spine before phases; not `/roadmap` |
| `ForgeProductMock` | PLG hero — static HTML/CSS forge timeline + spine; not a live run |
| `PlgScrollPlaque` | PLG split-flap title (`rotateX`) on the first fold; visual only (`aria-hidden`); sections keep `sr-only` H2s |
| `WelcomeVariantShell` / `StartDiagnosisCta` | Shared chrome for the three variant routes |
| `ScrollReveal` | PLG `/welcome/plg` — one-shot IO scroll fade; not a product-wide motion system |
| `welcome-motion.ts` | CAR-38 — stagger/duration/translate constants + hero delay styles (grill bands) |
| `profile-reuse.ts` | CAR-29 — `hydrateOnboardingFromProfile` writes diagnosis + intake into sessionStorage for `/onboarding/edit` |
| `DeployBadge` | Global fixed footer (`z-auto`) — deploy SHA/time + API health dot; stays **below** drawers (`z-40`/`z-50`); `local dev` when build env unset |
| `ChecklistProgress` | Shared study progress UI — `compact` (canvas card: `x/y` + thin mint bar) or `full` (drawer: label, bar, disclaimer); stats from `checklist-progress-stats.ts` |
| `checklist-progress-stats` | Pure helpers: `getChecklistProgress` (per topic) + `getTrailChecklistProgressPct` (item-pooled across topics via `sum completed / sum total`) |
| `InlineConfirm` | Asks in place, under the row it affects, before a revocation. Cancel holds the focus and Escape cancels |
| `ArtifactShell` topbar | Trail name is the title on the left, beside the logo. `mentor-report-link` is the only filled button. Fundamentals, Coding agent, and Feedback are quiet text. Locale, Privacy, and sign out follow a divider. **No** progress ring. `SetupHeader` and the identity-gate topbar use the same bar and the same quiet account cluster (`LearnerTopbarActions`); setup has no trail title and no mentor report; the gate shows Back to Welcome instead of sign out. Below 1024px (1280px when the bar carries the mentor report) the brand stays, the trail title stays and truncates, and one quiet Account menu button opens that cluster. Mentor report stays the only filled action, inside the menu. The bar sits above the page and under the drawers |
| `TrailProgressRing` | Compact ~44px SVG ring in **page intro** (below subtitle) — item-pooled checklist % (`accent-mint` stroke); **Study progress** label; hidden when no checklist items |
| `AssistantDrawer` | One right drawer with a Tutor / Mentor switch: the conversation the server kept, help level, ticked evidence, review suggestions, paused state. Mounted on Study, Roadmap, the mock interview and the result |
| `EvidencePanel` | Evidence list and form on `/study`; delete asks in place with `InlineConfirm` |
| `ConfirmAction` | A button that turns into its own `InlineConfirm`. Cancel gives the focus back |
| `PrivacySection` | One subject on `/privacy`: heading, explanation, notice, own loading and failure |
| `SensitiveNotice` | What looks like a secret or personal data in an evidence, hidden by default, with a choice to show it |
| `CvSignalList` | Résumé data as removable chips, on `/privacy` and `/onboarding/edit` |
| `SharedCopy` | The public copy of a trail. The owner reviews the same component before the link exists |
| `DismissButton` | The ✕ of every drawer |
| `VerticalSpineSkeleton` | Loading placeholder for artifact spine (`vertical-spine-skeleton`) — connector stubs match loaded layout |
| `VerticalSpine` connectors | Solid 2px `roadmap-connector-{id}` — `border` default, `warning` revisar, `accent-mint` selected |
| `AssessmentChooser` | `/validate?node=`: mock interview, technical interview and practical challenge, each saying whether it counts |
| `CriteriaList` | Grade by criterion; shared by the assessment result and `/report` |
| `useNodeStatusLabel` | One set of status words for the card and the drawer |
| `MentorReportView` | `/report` skills list, evidence cards and previous history — structured summary (gaps / correct answers / next step); `data-testid="mentor-report"` + `mentor-report-entry-{node_id}` |
| `EmbedHostQueue` | Content desk proof ritual — pending live host groups, sandbox preview with explicit confirmation before Liberate, and liberated host Revoke; shares the Reference viewer sandbox/referrer policy |
| `format-node-title.ts` | Display-only helpers — `formatNodeTitleForDisplay`, `formatGoalForDisplay` (Goal on `/report`), `humanizeNodeId`, `formatLegacyMentorSummary`; never mutates stored ids |
| `NodeDrawer` study checklist | Right drawer: collapsible sections default open, optional tutor row, sticky `validate-node-cta`; Escape + focus return; **does not** gate validation |
| `SkillNode` (canvas) | Uniform purple card — title, description, status in text and icon, optional `ChecklistProgress` compact when checklist items exist; no grade on card |
| Dismiss icon button | Square `h-9 w-9`, `text-red-400`, hover/focus `red-900/60` on dark elevated surfaces (drawer close); row delete uses lighter `text-red-500` + `red-500/10` (`EditableDiagnosis`) — same family, different weight |

When adding a **new** shared pattern (e.g. drawer shell, SSE row variant), document it in [PRODUCT-SOURCE-OF-TRUTH.md](./PRODUCT-SOURCE-OF-TRUTH.md) Implementation notes.

---

## Layout conventions

| Screen type | Layout |
|-------------|--------|
| **All routes** | Fixed bottom `DeployBadge` (~32px, `z-auto`); root `body` uses `pb-8` so CTAs are not covered; overlays (node drawer, assistant drawer) use `z-40`/`z-50` and stack above the badge |
| Marketing/entry | Centered hero, max-width ~720px |
| Recovery (CAR-27/29) | Centered column ~`max-w-lg` / `max-w-2xl`; border+surface rows; Continue / Open primary; share/resume/revoke/rename ghost; resume conflict chooser on `/resume/[token]` — no cards-as-decoration beyond interactive list rows |
| Editable diagnosis | Structured lists, full-width, single CTA "Generate roadmap" |
| Forge (during stream) | **Timeline only** — centered or full-width column, numbered steps 1–N |
| Forge reveal | Animation overlay → vertical roadmap materializes; after done, resume copy-once (`forge-resume-copy`) + optional email store (`forge-email-store`) beside roadmap CTA |
| Roadmap steady state | `ArtifactShell` topbar: trail title on the left, filled `mentor-report-link` on the right; page intro = subtitle + optional centered `trail-progress-ring`; spine + uniform nodes + solid card↔dot connectors; **click node** → accordion drawer + sticky validate CTA; optional tutor row in drawer |
| Mentor report | `/report` — learner header grid + study/mastery per skill + one card per official attempt + previous history; human **Goal** + topic titles; structured summary per entry; **Back to roadmap** CTA |
| Validation | Focus mode — question card dominant, minimal chrome |
| Study | `/study` — trail and skill title, four sections, one column up to `max-w-2xl`; focus mode hides the topbar |
| Mentor | Report via topbar `mentor-report-link` → `/report`; conversation in `AssistantDrawer`, opened from the line above the spine |

Desktop-first **1280px**. Mobile responsive nice-to-have for hackathon.

---

## Accessibility (minimum)

- Contrast: text-primary on bg passes WCAG AA for body text
- Status not color-only: pills include label text (e.g. "revisar", not just amber dot)
- Focus rings on interactive nodes and CTAs
- `data-screen` / `data-testid` on key regions for Gate B Playwright

---

## Hero moment checklist

Before merging UI for these screens, verify against prototype:

**Live Roadmap Forge**
- [ ] Timeline items appear sequentially (not all at once)
- [ ] Steps numbered 1–N during generation only
- [ ] **No graph/map visible during stream**
- [ ] No generic spinner as primary feedback

**Animation reveal**
- [ ] Stream items fly into vertical roadmap positions
- [ ] Transition feels like completion — no confetti
- [ ] Mission/next action visible after reveal

**Mastery validation**
- [ ] Headline: prove learning, not "quiz"
- [ ] Says whether the attempt counts before it starts
- [ ] Result shows score, each criterion, got right / improve / next step
- [ ] Optional collapsed mentor_summary

---

## Implementation mapping

| Prototype | Next.js target |
|-----------|----------------|
| `data-screen` attributes | App Router routes |
| `styles.css` variables | `tailwind.config.ts` theme |
| `FORGE_SCRIPT` mock | `EventSource` SSE consumer |
| Hash nav in `app.jsx` | Real routes + demo mode seed |

Handoff mapping: [README.md](./README.md) § Handoff → Next.js.
