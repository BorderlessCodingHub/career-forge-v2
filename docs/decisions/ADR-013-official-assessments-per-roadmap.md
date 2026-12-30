# ADR-013: Mastery comes from official assessments, kept per Roadmap

| Field | Value |
|-------|-------|
| **Status** | **Accepted** |
| **Date** | 2026-12-26 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251), stories 8 to 15 |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md): **Official assessment**, **Mock interview**, **Next Node**, **Previous history** |
| **Supersedes (partial)** | [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) freeze-before-promote as the way a Roadmap keeps its progress |

## Context

A mock interview could change a grade. A weak retry could withdraw an approval and lock Nodes after it. Two Roadmaps with the same Node shared one state row, so work on one showed on the other.

## Decision

1. **Two official modalities.** The technical interview and the practical challenge count. The mock interview gives feedback and practice gaps, and never writes a grade, an attempt, a status or a mastery score.
2. **The server decides.** It sets the questions and criteria from the learner's own Node, and ignores criteria sent by the browser. `/roadmap/sync` changes nothing once the learner has a forge. The model scores each criterion. The code averages them with equal weight, rounds down and applies the cutoff of 70. If grading or recording fails, the learner gets an error and nothing is recorded. The keyword score runs only outside production, when no model key exists. Practice suggested by a mock interview is never a criterion.
3. **Approval is never withdrawn.** A later attempt below 70 is recorded and marks **review recommended**. The best grade stays. A new pass clears the mark.
4. **Unlocking is derived.** A locked Node opens when all its prerequisites on that Roadmap are approved, and at once when it has none. Prerequisites that are not on the Roadmap are ignored; if none is left, the Node before it is required. An approval also writes down what it opened, for an older release to read. One Node is recommended, with a reason: the Next Node.
5. **Early mastery.** A learner may take an official assessment on a locked Node. A pass approves that Node only. A failure leaves it locked.
6. **State belongs to a Roadmap.** Status, checklist, attempts and practice gaps carry the forge artifact. An attempt is recorded on the Roadmap where it started, even if the learner opened another one since.
7. **Old records.** Migration 043 links a record only when its Node is on exactly one of the learner's Roadmaps. The others stay whole and show as **Previous history**. For a repeated Node, the open Roadmap keeps the status it was showing, without the attempts or ticks.

## Consequences

- Grading follows the Provider switch ([ADR-009](./ADR-009-provider-switch-openrouter.md), amended 2026-12-28).
- The practical challenge does not run code. The learner shows the test and its output, and the screen says so.
- Opening a Roadmap still refreshes the snapshot of the one being closed, because an older release reads progress from there.
- An older release must not run on the 043 schema. See the rollback steps in [DEPLOY-VPS](../engineering/DEPLOY-VPS.md).
- Attempts from before 043 have no modality or criteria. Only the last one of each Node had its feedback stored.
