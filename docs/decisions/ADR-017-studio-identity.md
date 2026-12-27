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
3. **One navigation.** Home, My roadmaps, Fundamentals and Report, at the top or at the bottom on phones. Account pages highlight none of them.
4. **Home goes on with the work.** `/` opens the Node where she stopped. A new trail starts at `/?new=1` with her specialization preselected.
5. **The map shows the real structure.** Levels and lines come from `prerequisites`. State has an icon and words, and each tile says what it needs. Phones show only the words. A forged Roadmap comes as one group; the seed catalog has several.
6. **At most one filled action per screen.** When a panel asks for a decision, such as the subscription, the action of the page becomes quiet.
7. **The Bancada of the prototype was left out.** It shows simulated data, and simulated content is out of scope.

## Consequences

- **Going back is a deploy.** The change adds no column and no migration, so the earlier version reads the same data. Migration 045, from [ADR-015](./ADR-015-learner-data-control.md), still cannot be undone.
- Figtree is served by the app at build time, not requested from another site by the browser.
- `ArtifactShell`, `SetupHeader` and `VerticalSpine` were removed.
