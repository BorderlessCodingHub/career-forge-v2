# Borderless theming — Career Forge

> **LABS01-251:** the learner area has its own tokens and no spine. See [ADR-017](../docs/decisions/ADR-017-studio-identity.md) and [design-tokens.md](./design-tokens.md). What follows holds for Welcome, legal and operator pages; its rows on the artifact topbar and spine are history.

> **Canonical visual language** for Career Forge within the Borderless ecosystem. Agents read this before UI work alongside [PRODUCT-SOURCE-OF-TRUTH.md](./PRODUCT-SOURCE-OF-TRUTH.md).

**Navigation:** [design-tokens.md](./design-tokens.md) · [UI-PRINCIPLES.md](./UI-PRINCIPLES.md) · [MOCK-PROTOTYPE-PLAN.md](./MOCK-PROTOTYPE-PLAN.md) · [UI-SUGGESTIONS-BACKLOG.md](./UI-SUGGESTIONS-BACKLOG.md)

---

## Reference images

| File | What it shows |
|------|----------------|
| [references/borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) | Borderless Community **Code Breakers** — app shell, sidebar, canvas roadmap, purple nodes, cyan progress |
| [references/borderless-logo-brand.png](./references/borderless-logo-brand.png) | Borderless logo — mint/cyan-green + purple interlocking ribbon on dark textured background |
| [references/roadmap-sh-vertical-ai-tutor.png](./references/roadmap-sh-vertical-ai-tutor.png) | **Secondary** — vertical spine + optional AI sidebar (layout only; colors follow Borderless) |

---

## Brand intent

Career Forge shares Borderless Community’s dark, premium dev-tool aesthetic. Steady-state roadmap should feel like **Code Breakers** (node canvas on dot grid), not generic indigo LMS chrome. Product flow stays HAC-21; only visual shell and tokens change.

---

## Color tokens

| Token | Hex | CSS variable | Usage |
|-------|-----|--------------|-------|
| `bg` | `#121212` | `--bg` | App background, canvas base |
| `bg-sidebar` | `#0A0A0A` | `--bg-sidebar` | Fixed left sidebar / artifact topbar |
| `surface` | `#1A1A1A` | `--surface` | Cards, inputs, top bar |
| `surface-elevated` | `#222222` | `--surface-elevated` | Modals, drawers, hover panels |
| `surface-node` | `#5316CC` | `--surface-node` | Roadmap topic nodes (brand purple) |
| `border` | `#2E2E2E` | `--border` | Borders, dashed connection lines |
| `border-soft` | `#1F1F1F` | `--border-soft` | Subtle dividers |
| `text-primary` | `#FFFFFF` | `--text` | Headings, node titles |
| `text-secondary` | `#9CA3AF` | `--text-2` | Labels, nav inactive, hints |
| `text-muted` | `#6B7280` | `--text-3` | Meta, timestamps |
| `accent` | `#5316CC` | `--accent` | CTAs, active nav pill, logo purple |
| `accent-mint` | `#2DEBB1` | `--accent-mint` | Progress fill, logo mint, highlights |
| `accent-mint-bright` | `#5AF5C8` | `--accent-mint-bright` | Progress bar peak, glow accents |
| `accent-glow` | `rgba(83, 22, 204, 0.22)` | `--accent-glow` | Focus rings, node selection |
| `mint-glow` | `rgba(45, 235, 177, 0.18)` | `--mint-glow` | Progress bar track glow |
| `success` | `#22C55E` | `--success` | Mastery / approved (semantic) |
| `warning` | `#F59E0B` | `--warning` | Review / attention |
| `locked` | `#4B5563` | `--locked` | Locked node |
| `evidence` | `#2DEBB1` | `--evidence` | Evidence (align with mint accent) |
| `grid-dot` | `rgba(255,255,255,0.04)` | — | Canvas dot grid (24px spacing) |

**Canonical anchors (CAR-34):** `#121212` / `#5316CC` / `#2DEBB1` from official site logo. Retired: `#44D5AD`, `#0D0B14` / `#7C3AED` / `#2DD4BF`.

### Gradients (logo-derived)

- **Brand ribbon:** `linear-gradient(135deg, #2DEBB1 0%, #5316CC 100%)` — logo mark, hero accents
- **Node progress:** `linear-gradient(90deg, #5AF5C8, #2DEBB1)` — fill inside node progress bars
- **Ambient mesh:** subtle purple + mint radial at canvas edges (low opacity)

---

## Layout — Borderless app shell

```
┌──────────┬────────────────────────────────────────────────────┐
│ Sidebar  │ Top bar: search (⌘K) · calendar · sign out          │
│ (fixed)  ├────────────────────────────────────────────────────┤
│ Logo     │                                                    │
│ Nav      │  Main canvas — dot grid, roadmap nodes             │
│ items    │  [zoom +/- fit] bottom-left  [minimap] bottom-right │
│          │                                                    │
│ Profile  │                                                    │
└──────────┴────────────────────────────────────────────────────┘
```

| Region | Spec |
|--------|------|
| **Sidebar** | ~240px fixed left; darker than main bg; nav items with icon + label; **active item** = solid purple pill (`--accent` bg, white text) |
| **Top bar** | Full width above canvas; search input rounded, muted border; utility actions right |
| **Canvas** | Full remaining viewport; dot grid background; pannable/zoomable (React Flow style in production) |
| **Zoom controls** | Floating stack bottom-left: +, −, fit view |
| **Minimap** | Small preview bottom-right on canvas |
| **AI sidebar** (Career Forge) | Optional right panel inside shell — Explain / Test / Chat; collapsible; does not replace canvas |

Reference: [borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png)

---

## Component specs

### Roadmap node (steady state)

| Property | Value |
|----------|-------|
| Shape | Rounded rectangle, ~12–16px radius |
| Background | `--surface-node` (`#5316CC`) |
| Title | White, 14–15px semibold |
| Progress bar | Track: dark inset; fill: `--accent-mint` → `--accent-mint-bright` |
| Border | None or 1px `rgba(255,255,255,0.08)` |
| Selected | `--accent-glow` outer glow + `--accent` border |

### Connections

| Property | Value |
|----------|-------|
| Style | Dashed, 1.5–2px |
| Color | `#4B5563` or `--border` |
| Arrow | Small arrowhead at target node |
| Active path | Optional mint tint on completed prerequisites |

### Search bar (top)

- Rounded full or large radius input
- Placeholder muted grey; icon left; shortcut hint `⌘ K` right inside field
- Background: `--surface` slightly lighter than canvas

### Status pills (Career Forge semantic)

Keep HAC-21 status enum; map colors to Borderless where possible:

| Status | Pill treatment |
|--------|----------------|
| `bloqueado` | `--locked` muted |
| `recomendado` | `--accent` purple soft bg |
| `em_estudo` | `--accent-mint` soft bg |
| `validar` | `--warning` |
| `aprovado` | `--success` |
| `revisar` | `--warning` stronger |

---

## Career Forge flow mapping (unchanged)

UX flow from [UX-FLOW.md](./UX-FLOW.md) does **not** change:

1. Goal → Onboarding → **Editable diagnosis** → Generate roadmap
2. **Forge stream** — timeline only, no graph on canvas during generation
3. **Animation reveal** — stream items animate into node positions on canvas
4. **Steady state** — Code Breakers–style canvas (not legacy indigo skill-graph dashboard)

| Phase | Shell behavior |
|-------|----------------|
| Marketing / goal / onboarding | Borderless shell optional; centered content OK |
| Editable diagnosis | Full-width content inside shell or simplified chrome |
| Forge stream | Timeline column; **hide canvas nodes** until reveal |
| Reveal | Canvas fades in; nodes materialize from stream |
| Steady `/roadmap` | `ArtifactShell` topbar (trail title on the left, filled `mentor-report-link` on the right) + page intro `trail-progress-ring` + vertical spine canvas with solid card↔dot connectors; Mentor from the line above the spine; **no** duplicate page `<h1>` |

### Artifact topbar + mentor (Next.js — 2026-05-28)

| Element | Spec |
|---------|------|
| **`trail-progress-ring`** | ~44px compact SVG ring, `accent-mint` stroke, center `%` — centered in page intro below subtitle; `getTrailChecklistProgressPct`: per-topic `getChecklistProgress` stats item-pooled; **Study progress** label; hidden when no checklist items |
| **Topbar actions** | Trail title on the left. `mentor-report-link` is the only filled control (`h-9`, `bg-accent`, `FileText`). Fundamentals, Coding agent, Feedback, and sign out are quiet text. Locale stays a segmented control after a divider |
| **Spine selection** | Active row dot: `border-accent-mint`, `shadow-[0_0_12px_var(--mint-glow)]` |
| **Spine branch connector** | Solid 2px horizontal line card ↔ spine dot — `border` default, `warning` revisar, `accent-mint` selected; `roadmap-connector-{id}` |
| **Loading** | `vertical-spine-skeleton` pulse placeholders with connector stubs — not a lone text spinner |

See [design-tokens.md](./design-tokens.md) · Implementation notes in [PRODUCT-SOURCE-OF-TRUTH.md](./PRODUCT-SOURCE-OF-TRUTH.md).

---

## Do / Don't

### Do

- Use flat dark backgrounds (`#121212` family)
- Use brand purple nodes (`#5316CC`) and mint progress fills (`#2DEBB1`)
- Implement fixed sidebar + top search bar for steady state
- Use dot grid on roadmap canvas
- Keep Portuguese (Brazil) copy and HAC-21 wow moments
- Map Tailwind theme to tokens in [design-tokens.md](./design-tokens.md)

### Don't

- Revert to indigo/navy Career Forge tokens (`#6366F1`, `#0B0F19`) for new UI
- Use generic LMS cards, confetti, or leaderboard chrome
- Show skill graph / canvas nodes during forge stream
- Treat roadmap.sh reference as color authority (layout only)
- Rename skill status enums without CHECKPOINT update

---

## Implementation checklist

- [ ] `tailwind.config.ts` maps all tokens above
- [ ] App shell component: sidebar + topbar + canvas slot
- [ ] Steady state: React Flow (or equivalent) with purple nodes + dashed edges
- [ ] Prototype Phase 1: [MOCK-PROTOTYPE-PLAN.md](./MOCK-PROTOTYPE-PLAN.md) — CSS variables in `prototype/styles.css`
- [ ] User feedback: append to [UI-SUGGESTIONS-BACKLOG.md](./UI-SUGGESTIONS-BACKLOG.md)

---

*HAC-23 — Borderless visual language for Career Forge · 2026-05-25 · artifact topbar + mentor avatar: 2026-05-28*
