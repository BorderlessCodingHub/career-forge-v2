# UI Principles — Career Forge

> How the product should *feel*. Tokens: [design-tokens.md](./design-tokens.md) · **Borderless:** [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md) · Prototype: [`prototype/`](./prototype/)

---

## Visual DNA

### Borderless Community (primary — HAC-23)

Career Forge lives inside the **Borderless** ecosystem. Steady-state UI should match the Code Breakers dashboard mood: deep purple-black canvas, fixed sidebar, top search bar, node-based roadmap on a dot grid.

| Element | Rule |
|---------|------|
| Background | Studio: `#0B0A10`. Welcome, legal and operator: `#121212` |
| Nodes | Dark tiles; violet border for the recommended one, lavender for the selected one |
| Accent | Studio: `#7C3AED` fills, `#C4B5FD` (`accent-ink`) for links and the current state. Elsewhere `#5316CC` |
| Connections | Lines from real prerequisites (`SkillMap`). Selected ones are lavender |
| Canvas | The map fits the page. No zoom and no minimap |

**References:** [borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) · [borderless-logo-brand.png](./references/borderless-logo-brand.png)

Full token table + component specs: [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md)

### roadmap.sh minimalism (layout baseline)

- Calm dark canvas, generous whitespace, clear hierarchy
- One primary action per screen
- Dev-friendly — feels like a tool, not a course marketplace
- Reference mood: [roadmap.sh](https://roadmap.sh) backend beginner — **layout inspiration only**

### Goal picker (LABS01-251)

- **Layout:** art and title on the left, one form on the right; one column on phones
- **Choices:** specialization, then Express or Personalized. The one she follows is preselected
- **Required:** objective and experience. Hours are required for Express only
- **What is missing** is said under the field, after she tries to continue

### Onboarding diagnostic — pill rounds (HAC-24)

- **Not chat bubbles** — batch 2 questions per round in pill cards
- Each pill: tag label + prompt + textarea
- Up to 2 rounds; Express has at most one question
- Sidebar shows a live "What the AI is mapping" checklist

### Steady-state roadmap canvas (HAC-21 + Borderless + HAC-24)

- **Map of zones** — one zone per category (a forged Roadmap has one); Nodes that do not depend on each other sit side by side; lines follow `prerequisites`
- Each Node: status with icon and words, title, what it needs, study `x/y`
- On phones the lines go and the words stay
- One panel beside the map holds the only filled button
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
| **Navigation** | Top row; a bar at the bottom on phones |
| **Top bar** | Search (⌘K hint), calendar/utilities, sign out — above canvas |
| **Main canvas** | The skill map, with one panel beside it |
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
| `LandingRecoveryGate` | Loads `/` and chooses: `StudioHome`, `GoalPicker`, or the saved-diagnosis screen when there is no trail |
| `StudioHome` / `TrailProgressPanel` | Início: goes on with the active trail; mastery and study counted apart |
| `ButtonLink` | A link with the look of `Button` |
| `PageHeading` | Tag, title, lead and actions at the top of every studio screen |
| `StudioArt` | Isometric drawing of a specialization. Decorative |
| `GoalPicker` / `ExperienceFields` | New trail: specialization, Express or Personalized, objective, experience, hours |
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
| `ChecklistProgress` | Shared study progress UI — `compact` (`x/y` + thin mint bar) or `full` (label, bar, disclaimer); stats from `checklist-progress-stats.ts` |
| `checklist-progress-stats` | Pure helpers: `getChecklistProgress` (per topic) + `getTrailChecklistProgressPct` (item-pooled across topics via `sum completed / sum total`) |
| `InlineConfirm` | Asks in place, under the row it affects, before a revocation. Cancel holds the focus and Escape cancels |
| `StudioArea` / `StudioTopbar` / `AccountLink` | The learner area: theme, four destinations, Agents, and the avatar that opens the account. Bottom bar on phones |
| `SplitPage` / `PageHeading` / `BackLink` | Title and art beside one panel; the title of a page; the way back |
| `Sheet` / `OptionGroup` / `Meter` / `ProgressBar` | Grid paper with corner marks; one choice among a few; the grade ring; study progress |
| `Bench` / `MiniBench` | The illustrative experiment of a new trail and of Practice. Always labeled as an example; it stores and sends nothing |
| `AccountScreen` / `Panel` / `Row` / `Quota` | `components/account/parts.tsx`: account pages in panels of two columns, one line per link or setting, and the quota of the month |
| `useTrailTitle` | One name for a trail on every screen: hers, or the specialization in her language |
| `AssistantDrawer` | One right drawer with a Tutor / Mentor switch: the conversation the server kept, help level, ticked evidence, review suggestions, paused state. Mounted on Study, Roadmap, the mock interview and the result |
| `EvidencePanel` | Evidence list and form on `/study`; delete asks in place with `InlineConfirm` |
| `ConfirmAction` | A button that turns into its own `InlineConfirm`. Cancel gives the focus back |
| `PrivacySection` | One subject on `/privacy`: heading, explanation, notice, own loading and failure |
| `SensitiveNotice` | What looks like a secret or personal data in an evidence, hidden by default, with a choice to show it |
| `CvSignalList` | Résumé data as removable chips, on `/privacy` and `/onboarding/edit` |
| `SharedCopy` | The public copy of a trail. The owner reviews the same component before the link exists |
| `DismissButton` | The ✕ of every drawer |
| `SkillMapSkeleton` | Loading placeholder of the map |
| `SkillMap` / `SkillNode` | The map: zones, levels and connectors from `prerequisites` |
| `AssessmentChooser` | `/validate?node=`: mock interview, technical interview and practical challenge, each saying whether it counts |
| `CriteriaList` | Grade by criterion; shared by the assessment result and `/report` |
| `useNodeStatusLabel` | One set of status words for the card and the drawer |
| `MentorReportView` | `/report` skills list, evidence cards and previous history — structured summary (gaps / correct answers / next step); `data-testid="mentor-report"` + `mentor-report-entry-{node_id}` |
| `EmbedHostQueue` | Content desk proof ritual — pending live host groups, sandbox preview with explicit confirmation before Liberate, and liberated host Revoke; shares the Reference viewer sandbox/referrer policy |
| `format-node-title.ts` | Display-only helpers — `formatNodeTitleForDisplay`, `formatGoalForDisplay` (Goal on `/report`), `humanizeNodeId`, `formatLegacyMentorSummary`; never mutates stored ids |
| `NodeDrawer` | The Node panel of the map: beside it on desktop, a sheet on phones. State, needs, study progress, gaps and actions; activities stay in Study |
| `SkillNode` | Tile of the map: status in text and icon, title, what it needs, compact `ChecklistProgress`. The look follows the state; no grade |
| Dismiss icon button | Square `h-9 w-9`, `text-red-400`, hover/focus `red-900/60` on dark elevated surfaces (drawer close); row delete uses lighter `text-red-500` + `red-500/10` (`EditableDiagnosis`) — same family, different weight |

When adding a **new** shared pattern (e.g. drawer shell, SSE row variant), document it in [PRODUCT-SOURCE-OF-TRUTH.md](./PRODUCT-SOURCE-OF-TRUTH.md) Implementation notes.

---

## Layout conventions

| Screen type | Layout |
|-------------|--------|
| **All routes** | Fixed bottom `DeployBadge` (~32px, `z-auto`); root `body` uses `pb-8` so CTAs are not covered; overlays (node drawer, assistant drawer) use `z-40`/`z-50` and stack above the badge |
| Marketing/entry | Centered hero, max-width ~720px |
| My roadmaps | One card per trail, with its art and progress; only the active one has the filled Open button; rename and ⋯ on each |
| Editable diagnosis | Structured lists, full-width, single CTA "Generate roadmap" |
| Forge (during stream) | **Timeline only** — centered or full-width column, numbered steps 1–N |
| Forge reveal | Animation overlay → vertical roadmap materializes; after done, resume copy-once (`forge-resume-copy`) + optional email store (`forge-email-store`) beside roadmap CTA |
| Roadmap steady state | Title, numbered stages, and the Node panel beside them |
| Mentor report | `/report` — learner header grid + study/mastery per skill + one card per official attempt + previous history; human **Goal** + topic titles; structured summary per entry; **Back to roadmap** CTA |
| Validation | Focus mode — question card dominant, minimal chrome |
| Study | `/study` — three columns: steps, reading, assistant; focus mode hides the navigation |
| Mentor | `/report` is a destination of the navigation; conversation in `AssistantDrawer`, opened from the map page |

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
