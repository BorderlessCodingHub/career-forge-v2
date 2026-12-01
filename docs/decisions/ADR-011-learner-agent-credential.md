# ADR-011: Learner agent credential

| Field | Value |
|-------|-------|
| **Status** | **Accepted** — grill 2026-11-30 |
| **Date** | 2026-11-30 |
| **Deciders** | Pedro Alano |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md) — **Learner agent credential**, **Coding agent**, **Roadmap presence** |
| **Extends** | [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) one active Roadmap · [ADR-005](./ADR-005-identity-gate-product-entry.md) Email identity and paywall · [ADR-006](./ADR-006-sign-out-jti-revocation.md) Sign out kills the browser JWT only |

---

## Context

A learner wants her Coding agent (Cursor, Claude Code, or another client on her machine) to read her Roadmaps and update her progress. The browser session is a Career Forge access JWT. That JWT lasts 90 days and can start diagnosis and forge. Sign out exists to kill a stolen one. Progress on a Roadmap is the checklist of Tasks and References. Node status and mastery move when she forges and when she validates mastery.

## Decision

Career Forge exposes a remote MCP endpoint on the same deploy as the API. The Coding agent connects to that URL with a **Learner agent credential**.

The credential is a named secret the learner creates under a fresh Email identity proof: her Career Forge password, or a new OTP. The open browser session is not enough. The product shows the secret once, then stores only a hash. She may hold several. Each lasts until she revokes that one. Sign out does not revoke them. She creates, lists, and revokes them from the learner top bar (**Coding agent** / **Agente de código**), which is available with Email identity before the first forge.

The credential allows three acts, and no others:

1. List her saved Roadmaps: title, goal, which one is active, and when it was forged. The list does not switch the active Roadmap.
2. Read the active Roadmap as the product shows it: status, mastery, Tasks, References, prerequisites, and outcomes, including each item's id.
3. Mark or unmark one Task or one Reference on a Node that is not locked. One item per call.

Without an active forge, the list is empty and the read and the checklist fail. The catalog fallback is not part of this surface. A locked Node is refused here only. The checklist in the product UI keeps today's rule. The agent does not change Node status, mastery, or run Validate mastery. An existing Roadmap stays available when the paywall blocks a new forge. Marking an item done counts as Roadmap presence. Clearing a tick does not.

## Considered options

- Paste the browser access JWT into the agent. Rejected: that JWT starts diagnosis and forge, and Sign out would no longer bound a stolen session once the agent held it.
- OAuth device flow against Email identity. Rejected for this cut: a scoped secret in the client config matches the OTP and password Career Forge already issues.
- Sign out revokes Learner agent credentials. Rejected: the Coding agent is not the browser session.
- Mint the credential from the open session alone. Rejected: a stolen 90-day JWT could create a secret that survives Sign out.
- Let the agent set a Node to approved. Rejected: approval is Validate mastery.
- Serve the static catalog when she has no forge. Rejected: the agent would write learner state she never forged.
- Refuse locked Nodes in the product checklist too. Rejected: this decision binds the Coding agent only.

## Consequences

- The credential is a new secret. It is not an access JWT, a share link, or a resume link.
- A Coding agent that only holds this credential cannot start a forge, a diagnosis, or a mastery validation.
- Continuity email waits while her agent marks Tasks and References done.
- The product checklist can still tick a locked Node. The Coding agent cannot.
