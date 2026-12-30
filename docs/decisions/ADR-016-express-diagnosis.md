# ADR-016: Express diagnosis beside the interview

| Field | Value |
|-------|-------|
| **Status** | **Accepted** |
| **Date** | 2026-12-26 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251), story 7 |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md): **Diagnosis** |
| **Amends** | [ADR-001](./ADR-001-adaptive-diagnosis-ctrr.md), [ADR-002](./ADR-002-universal-profile-framework.md) |

## Context

The interview was the only way to a Roadmap. Someone who already knows her goal, experience and time had to answer it anyway. The profile that came out could be edited only in part: objective, experience and time could not be corrected.

## Decision

1. **She chooses.** Express uses what she declares: specialization, objective, experience and hours per week. The personalized interview stays as it was, up to two rounds.
2. **Express asks at most one question**, and only when the model finds that something essential is missing. The hours are required, so the question is never about pace or limits: the server drops one that is.
3. **Both use the same graph and the same profile.** `diagnosis_interview` reads `intake.mode`. The five dimensions, the soft gate and the finalize step do not change.
4. **She corrects the premises.** The review screen edits objective, experience and hours, besides strengths, gaps and priorities. The forge reads what she confirms.
5. **Changing the intake starts over.** An open interview goes on only when specialization, objective, experience, hours and mode are the same and there is no new résumé.

## Consequences

- An Express profile has less evidence, so its confidence is lower and the soft gate can apply more often.
- `mode` and `weekly_hours` live in the JSON that already exists. There is no migration, and the earlier version reads these profiles and ignores both fields.
- The entitlement rule does not change: either way counts as the diagnosis of that forge.
