# Claude Design — Career Forge

UI documentation generated in Claude Design, per-screen product intent, and the **source of truth** for agents implementing the front-end.

---

## Start here (agents)

| Doc | Purpose |
|-----|---------|
| **[PRODUCT-SOURCE-OF-TRUTH.md](./PRODUCT-SOURCE-OF-TRUTH.md)** | **Canonical** — hierarchy, flow summary, implementation notes |
| **[BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md)** | **Canonical theming** — Borderless palette, shell, canvas, nodes (HAC-23) |
| **[UX-FLOW.md](./UX-FLOW.md)** | Screen-by-screen flow + old vs new paradigm (HAC-21) |
| **[SCREEN-INTENT.md](./SCREEN-INTENT.md)** | Per-screen must-match constraints |
| [PRODUCT-VISION.md](./PRODUCT-VISION.md) | North star, pillars, demo narrative |
| [UI-PRINCIPLES.md](./UI-PRINCIPLES.md) | Visual DNA, tokens, component patterns |
| [design-tokens.md](./design-tokens.md) | Borderless color/type tokens |
| [MOCK-PROTOTYPE-PLAN.md](./MOCK-PROTOTYPE-PLAN.md) | HTML prototype evolution (Phase 1–4) |
| [UI-SUGGESTIONS-BACKLOG.md](./UI-SUGGESTIONS-BACKLOG.md) | User UI feedback backlog |
| [SCREEN-INTENT-MAP.md](./SCREEN-INTENT-MAP.md) | Route table + quick reference |
| [premium-landings/README.md](./premium-landings/README.md) | Welcome = B (Next); Premium A bake-off HTML; Vite `b/` frozen |

**Before UI work:** read PRODUCT-SOURCE-OF-TRUTH → UX-FLOW → SCREEN-INTENT → [BORDERLESS-THEMING](./BORDERLESS-THEMING.md) → open [Code Breakers reference](./references/borderless-code-breakers-dashboard.png) → read [docs/CHECKPOINT.md](../docs/CHECKPOINT.md).

**After UI paradigm change:** update PRODUCT-SOURCE-OF-TRUTH (rule: [.cursor/rules/ui-product-sync.mdc](../.cursor/rules/ui-product-sync.mdc), skill: [.cursor/skills/ui-product-sync/SKILL.md](../.cursor/skills/ui-product-sync/SKILL.md)).

---

## Canonical flow (HAC-21, amended by LABS01-251)

```
Bancada (public) → account → Goal form → Express or interview → Editable diagnosis → [Generate roadmap] → Forge stream (steps only) → Animation reveal → Skill map → Study / Validate
```

The learner area follows the approved **L2 Borderless** prototype with real data ([ADR-017](../docs/decisions/ADR-017-studio-identity.md)). That prototype lives only on the branch `prototype/learn-redesign`, in `claude-design-docs/learn-redesign/`. What stays different on purpose: [ESTUDIO-BORDERLESS](../docs/product/ESTUDIO-BORDERLESS.md).

Details: [UX-FLOW.md](./UX-FLOW.md)

---

## First prototype (history)

Files exported from Claude Design (standalone React via Babel):

| File | Contents |
|---------|----------|
| [prototype/index.html](./prototype/index.html) | Redirect entry — use with local server |
| [prototype/README.md](./prototype/README.md) | **How to run** — `python3 -m http.server 8765` |
| [prototype/Career Forge.html](./prototype/Career%20Forge.html) | Main app entry |
| [prototype/app.jsx](./prototype/app.jsx) | Router / shell |
| [prototype/screens-flow.jsx](./prototype/screens-flow.jsx) | Onboarding + goal picker + diagnosis result (legacy) |
| [prototype/screens-forge.jsx](./prototype/screens-forge.jsx) | Live Roadmap Forge + reveal (legacy split layout) |
| [prototype/screens-dashboard.jsx](./prototype/screens-dashboard.jsx) | Skill graph steady state (legacy) |
| [prototype/skill-graph.jsx](./prototype/skill-graph.jsx) | Graph + nodes |
| [prototype/components.jsx](./prototype/components.jsx) | Design system components |
| [prototype/styles.css](./prototype/styles.css) | Tokens + layout |

```bash
cd claude-design-docs/prototype
python3 -m http.server 8765
open http://localhost:8765/
```

Legacy URL `Career OS.html` redirects automatically.

### Prototype drift

> **HAC-21:** The HTML prototype reflects the **old** paradigm (read-only confirmation, split forge with graph, skill-graph dashboard). Use it for **tokens and components**, not for flow or steady-state layout.

| Aspect | Prototype (legacy) | Docs (HAC-21 truth) |
|---------|-------------------|---------------------|
| Post-diagnosis | Read-only result | Editable diagnosis + "Generate roadmap" |
| Forge | Timeline + graph skeleton | Timeline only |
| Steady state | Skill graph dashboard | Skill map with the Node panel; study on its own page |

---

## Visual positioning (Borderless — HAC-23)

> Holds for Welcome, legal and operator pages. The learner area uses the Studio identity ([ADR-017](../docs/decisions/ADR-017-studio-identity.md)).

- **Identity:** Borderless Community — deep purple + mint/cyan, sidebar shell + canvas (Code Breakers)
- **Inspired by** [roadmap.sh](https://roadmap.sh) — optional AI tutor sidebar (secondary layout)
- **Evolved into** an adaptive skill graph on canvas — purple nodes, mint progress, dashed dependencies
- **Not** a generic LMS, gamification, or legacy indigo navy

References: [borderless-code-breakers-dashboard.png](./references/borderless-code-breakers-dashboard.png) · [borderless-logo-brand.png](./references/borderless-logo-brand.png)

Details: [BORDERLESS-THEMING.md](./BORDERLESS-THEMING.md) · [UI-PRINCIPLES.md](./UI-PRINCIPLES.md)

---

## Screens (demo flow — HAC-21)

| # | Route | Name | Wow |
|---|------|------|-----|
| 0 | `/` | **Bancada** (visitor) · Início (signed in) | Tries a specialization before any account · goes on where she stopped |
| 1 | `/?new=start` | Goal form | Objective, experience, hours; Express or personalized |
| 2 | `/onboarding` | AI Diagnosis | Express: at most one question. Interview: 2 questions/round, up to 2 rounds |
| 3 | `/onboarding/edit` | **Editable diagnosis** | User corrects premises, strengths and gaps |
| 4 | `/forge` | **Live Roadmap Forge** | Streaming timeline (steps 1–N) — no graph |
| 4b | `/forge/complete` | **Animation reveal** | The map itself comes in |
| 5 | `/roadmap` | **Skill map** | Numbered stages, real prerequisites, Node panel |
| 5b | `/study` | Study | Practice, concepts, references, evidence, Tutor |
| 6 | `/validate?node=` | Mastery validation | Mock interview, technical interview or practical challenge |
| 7 | `/roadmap` (updated) | Adaptive + Mentor | Roadmap reacted after validation |
| 8 | `/report` | Evidence report | Studied and validated counted apart |
| 9 | `/account`, `/privacy` | Account and data | Preferences, subscription, links, export, deletion |

Full intent: [SCREEN-INTENT.md](./SCREEN-INTENT.md) · [UX-FLOW.md](./UX-FLOW.md)

---

## Live Roadmap Forge (hero UX — HAC-21)

After the editable diagnosis, the user clicks **"Generate roadmap"** and **watches the AI think**:

**During generation — timeline only:**
- Numbered steps 1, 2, 3, 4…
- Reasoning (`reasoning_delta`)
- Artifacts (`artifact_found`)
- Decisions (`decision`)
- **No skill graph visible**

**On completion:**
- Animation — each stream item flies into the vertical layout
- Transition to steady state at `/roadmap`

Mocked script in `screens-forge.jsx` (`FORGE_SCRIPT`) — the real implementation uses SSE from FastAPI + LangGraph. The UI consumes timeline only; `node_updated` feeds backend state, not a visual preview during the stream.

Spec: [docs/stack-and-roadmap-forge.md](../docs/stack-and-roadmap-forge.md)

---

## Design tokens

See [design-tokens.md](./design-tokens.md) and `prototype/styles.css`.

---

## Handoff → Next.js

When implementing:

1. Extract tokens → `tailwind.config.ts`
2. Map components → `apps/frontend/components/`
3. Follow the routes in [UX-FLOW.md](./UX-FLOW.md) — not the prototype's legacy hash routes
4. Forge timeline → consumes `EventSource` SSE (timeline only)
5. Reveal → the skill map with its entry animation
6. Steady state → skill map + Node panel; Tutor and Mentor share one assistant panel

Record divergences in [PRODUCT-SOURCE-OF-TRUTH.md](./PRODUCT-SOURCE-OF-TRUTH.md) → Implementation notes.

---

## Implementation stack

The front-end consumes the FastAPI API. See [docs/stack-and-roadmap-forge.md](../docs/stack-and-roadmap-forge.md) · Product: [docs/CHECKPOINT.md](../docs/CHECKPOINT.md)
