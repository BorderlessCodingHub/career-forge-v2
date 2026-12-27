# ADR-015: The learner controls what Career Forge keeps about her

| Field | Value |
|-------|-------|
| **Status** | **Accepted**, with the deletion and backup terms still open |
| **Date** | 2026-12-26 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251), stories 28 to 42 |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md): **Résumé data**, **Evidence**, **Tutor**, **Mentor** |
| **Amends** | [ADR-001](./ADR-001-adaptive-diagnosis-ctrr.md), [ADR-014](./ADR-014-study-and-assistance.md) |

## Context

Career Forge kept the résumé file and its text on the profile, on the diagnosis session and on run records. Conversations could not be deleted. Evidence could leave with a secret in it. A deletion request did not say what it would do.

## Decision

1. **The résumé is read once.** Its file and text exist only while the diagnosis runs. They are never written to the database, and the browser drops its copy when the interview ends. What was read (skills, roles, education, excerpts, years) waits for her review, and only what she confirms goes to her profile. Migration 045 removes the files already stored. It cannot be undone.
2. **Deleting a conversation makes the AI forget it.** Tutor and Mentor have no memory besides the conversation. A reply that was being written from a deleted conversation is dropped. Evidence, notes and assessments stay.
3. **Evidence is checked before it leaves.** A search for keys, emails, phones, documents and card numbers runs on the server. What it finds is hidden in what the Tutor receives and in shared copies, unless she chooses to send it as written, for that evidence, that time. The screen says the search can miss something.
4. **A shared link can include evidence she ticks.** She sees the final copy before the link exists. Deleting the evidence takes it out of every link. Editing it does not change a copy already approved.
5. **The export has five groups.** Profile, Roadmaps, assessments, evidence and conversations, in a ZIP with JSON and readable text. No passwords, credentials or links. It waits while an official attempt is open, because it would show the conversations the pause hides.
6. **Conversations and résumés are not traced.** The Tutor, the Mentor and the diagnosis turn that reads a résumé do not go to LangSmith.
7. **The deletion screen says what is known.** What stops now, what will be erased, what may remain, and where the request stands. `ACCOUNT_DELETION_DAYS` and `BACKUP_RETENTION_DAYS` hold the terms. While they are empty, the screen says the term is not set.

## Consequences

- **Nothing erases the account yet.** The request stops links, agents and reminders. Someone has to erase the data. The terms, the retained categories and who does it must be decided before production.
- Résumé data is shown and exported. It does not feed the forge.
- The search covers evidence. It does not read messages she types, and it cannot promise to find everything.
- A conversation may quote evidence deleted later. She deletes the conversation apart.
- LangSmith, when tracing is on, still receives the interview without the résumé, the forge and the assessments.
- Backups made before 045 still hold résumé files until they expire.
