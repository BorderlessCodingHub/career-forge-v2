# ADR-019: A generated skill belongs to the Roadmap, not to the shared table

| Field | Value |
|-------|-------|
| **Status** | **Accepted** |
| **Date** | 2026-12-28 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251) |
| **Builds on** | [ADR-013](./ADR-013-official-assessments-per-roadmap.md) for state per Roadmap, [ADR-015](./ADR-015-learner-data-control.md) for deletion |

## Context

`skill_nodes` has one row for each skill id, and every learner whose plan uses that id points at it. Each forge rewrote the generated rows with the text of its own plan. So one learner's forge could lock a Node on another learner's Roadmap, and the reason written for one learner stayed after she deleted her account.

## Decision

1. **The Roadmap owns its Nodes.** Prerequisites, key concepts, reason, outcomes and criteria of a generated Node are read only from the learner's own Roadmap. Without a Roadmap, they are read from her own state row.
2. **The shared row is an anchor.** It has the id, a title and a place on the map, so that other records can point at it. A later plan with the same id does not change it.
3. **Deletion reaches the anchor.** Processing an account deletion removes the generated skills no other learner uses. When another learner uses one, its title becomes the id. That learner's Roadmap keeps its own title.
4. **Migration 048 empties what was there.** It first gives each Roadmap the parts missing from its copy. It keeps no backup of the text, because the backup would hold what the deletion promises to remove.

## Consequences

- 048 cannot be undone. An older image runs on this schema, and it writes private text to the shared rows again until 048 runs once more.
- A learner without any Roadmap, from before forges were saved, still reads her prerequisites from the shared row. 048 leaves those in place, and no new plan writes there.
- Seeded catalog skills are not affected. Their text is editorial.

## Rejected

- One shared row for each learner and skill. The Roadmap already holds that copy, and a second one can disagree with it.
- Making the generated ids unique. It would fix new plans only, and leave the private text behind.
