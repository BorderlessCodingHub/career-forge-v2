# ADR-017: The studio identity covers the learner area only

| Field | Value |
|-------|-------|
| **Status** | **Accepted** |
| **Date** | 2026-12-26 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251), stories 1 to 6 |
| **Amends** | The CAR-34 palette in [BORDERLESS-THEMING.md](../../claude-design-docs/BORDERLESS-THEMING.md), for the learner area |

## Context

Each learner screen had its own header, width and hierarchy. The approved prototype (L2 Borderless) uses colors that CAR-34 had retired. Welcome, legal and operator pages are not part of this change.

## Decision

1. **The theme has a boundary.** `StudioArea` sets `data-area="studio"`, and `studio.css` redefines the existing tokens under it. A component uses the same token names in and out of the studio.
2. **Text and fill have different violets.** `accent` fills. `accent-ink` is for links and the current state, because the fill violet does not reach 4.5 to 1 as text.
3. **One navigation.** Home, Roadmaps, Fundamentals and Report, at the top or at the bottom on phones. Account pages highlight none of them. The avatar opens the account ([ADR-018](./ADR-018-account-reminders-subscription.md)).
4. **Home goes on with the work.** `/` opens the Node where she stopped. A new trail starts at `/?new=1` with her specialization preselected.
5. **The map shows the real structure.** Levels and lines come from `prerequisites`. State has an icon and words, and each tile shows the finished activities as `x/y`. On a wide screen a tile names what it needs only when the Node is blocked, because the lines show the rest. Phones have no lines, so every tile names what it needs. Reading the Roadmap again does not open a stage she folded. (Amended on 2026-12-28.) A forged Roadmap comes as one group, so its levels are the numbered stages that fold; the seed catalog has several groups.
6. **At most one filled action per screen.** When a panel asks for a decision, such as the subscription, the action of the page becomes quiet. A question that confirms an action has no filled button (2026-12-28).
7. **The Bancada is an illustration, and says so.** Amended on 2026-12-27. It is the first screen of a visitor at `/` ([ADR-005](./ADR-005-identity-gate-product-entry.md) §7), it opens a new trail at `/?new=1`, and a compact version sits in the Practice of a Node. Its numbers are fixed examples under the label "Illustrative example". Nothing she does there is sent, graded or used by the diagnosis, and she can skip it. Before this date it was left out as simulated content.
8. **One place for each thing.** The panel of a Node on the map says its state, what it needs and its gaps. Activities and references are ticked in Study.
9. **The map belongs to the active Roadmap.** A screen about another Roadmap goes back to the list at `/forges`, never to the map (2026-12-28).
10. **A panel over the page holds the keyboard.** The page under it is `inert` until the panel closes (2026-12-28).

## Consequences

- **Going back is a deploy.** The identity adds no column and no migration, so the earlier version reads the same data. The account screens add migration 047 (ADR-018). Migration 045, from [ADR-015](./ADR-015-learner-data-control.md), still cannot be undone.
- Figtree is served by the app at build time, not requested from another site by the browser.
- `ArtifactShell`, `SetupHeader` and `VerticalSpine` were removed.
