# ADR-014: Study has its own page, and the assistants pause during an official attempt

| Field | Value |
|-------|-------|
| **Status** | **Accepted** |
| **Date** | 2026-12-26 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251), stories 16 to 26 |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md): **Study**, **Evidence**, **Tutor**, **Mentor**, **Paused assistance** |
| **Amends** | [ADR-009](./ADR-009-provider-switch-openrouter.md), [ADR-010](./ADR-010-fundamentals.md), [ADR-011](./ADR-011-learner-agent-credential.md) |

## Context

Study happened inside the node drawer. Nothing remembered where the learner stopped. Tutor and Mentor kept their conversation in the browser, answered during official assessments, and the Mentor could not be opened from the interface.

## Decision

1. **One study page per Node.** `/study` has Practice, Concepts, References and Evidence. The server keeps the section, the last Reference and focus mode, per Node and Roadmap. Opening a Reference moves the position and never marks it as studied.
2. **Evidence is optional and private.** It is an explanation, code, a result or a link. Saving it sends nothing to a model and changes no grade. The Tutor reads only the evidence the learner ticks for that message.
3. **Two assistants, one panel.** The Tutor speaks about one Node. The Mentor speaks about one Roadmap. The server keeps each conversation, and the browser cannot supply history. The last six messages go to the model.
4. **The learner sets the help.** Hint, example or commented solution, chosen for each message. It returns to hint after each reply. Without a model, the Tutor says what it knows and does not claim to have a solution.
5. **Assistance pauses in official attempts.** Fetching the questions opens the attempt. Until it is handed in or left, both assistants answer 409 on every Roadmap of the learner, in every tab, and their conversations stay hidden. A reply still being written when the attempt opens is dropped. An abandoned attempt expires after four hours. The mock interview and the review of a result have assistance.
   **The Coding agent pauses too** (2026-12-28). `teach_next_node` answers that lessons are paused. `read_roadmap` and `set_checklist_item` still work, but return only titles, state, progress and the ids to mark, without reasons, outcomes or criteria. The Mentor's suggestions pause with it.
   **An ended attempt cannot be handed in.** The answers carry the id of their attempt. Two tabs share one attempt, and it counts once. After it is left, handed in or expired, the server refuses its answers and records nothing. The learner keeps her text and can start a new attempt.
6. **The Mentor suggests and does not act.** A suggestion shows the attempt behind it and can be ignored. Ignoring it changes nothing on the Roadmap, and a newer attempt can raise a new one.
7. **Runs do not keep the text.** The GraphRun of a Tutor or Mentor call never stores the message, evidence or reply. The conversation table is the only copy in our database.

8. **Study kept before the first Roadmap.** It belongs to no Roadmap, and it is not assigned to one. The evidence shows apart, to edit or delete.
9. **What she has not sent is hers** (2026-12-28). A message not sent stays in the memory of the tab, one per conversation. It does not go to the server or to browser storage. A reload, signing out or another account drops it. To edit another evidence with an unsaved one open, she confirms first.

## Consequences

- She can still leave an attempt, ask for help and open a new one with the same questions. The questions do not vary yet.
- Conversations from before the first Roadmap show on `/privacy`, to delete ([ADR-015](./ADR-015-learner-data-control.md)).
- The Mentor now calls a model (`MENTOR_MODEL`), so it costs money on each message. The cost gate has no Mentor sample yet.
- The pause covers Career Forge. It cannot stop a tool outside it, or a lesson the agent already wrote. The Study page still shows the Tasks. It reduces help and is not proctoring.
- Tutor and Mentor calls are not sent to LangSmith, and evidence is checked for secrets before it leaves ([ADR-015](./ADR-015-learner-data-control.md)).
- An older release ignores the 044 tables. See the rollback steps in [DEPLOY-VPS](../engineering/DEPLOY-VPS.md).
