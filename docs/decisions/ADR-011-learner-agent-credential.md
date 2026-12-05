# ADR-011: Learner agent credential

| Field | Value |
|-------|-------|
| **Status** | **Accepted** — grill 2026-11-30 · **Amend 2026-12-04:** Coding agent connect replaces the fresh email proof |
| **Date** | 2026-11-30 |
| **Deciders** | Pedro Alano |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md) — **Learner agent credential**, **Coding agent**, **Coding agent connect**, **Roadmap presence** |
| **Extends** | [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) one active Roadmap · [ADR-005](./ADR-005-identity-gate-product-entry.md) Email identity and paywall · [ADR-006](./ADR-006-sign-out-jti-revocation.md) Sign out kills the browser JWT only |

---

## Context

A learner wants her Coding agent (Cursor, Claude Code, or another client on her machine) to read her Roadmaps and update her progress. The browser session is a Career Forge access JWT. That JWT lasts 90 days and can start diagnosis and forge. Sign out exists to kill a stolen one. Progress on a Roadmap is the checklist of Tasks and References. Node status and mastery move when she forges and when she validates mastery.

## Decision

Career Forge exposes a remote MCP endpoint on the same deploy as the API. The Coding agent connects to that URL with a **Learner agent credential**.

She grants the credential through a **Coding agent connect** (amendment 2026-12-04). The Coding agent opens a browser visit under a name it claims. That visit shows her Email identity and the three acts below. She allows it in that same visit, and the credential is handed only to the Coding agent that opened the visit. She never sees the secret. Career Forge stores only a hash. The agent holds it until she revokes that one. A second allow is another credential. Sign out does not revoke it. The **Coding agent** page lists and revokes. It is available with Email identity before the first forge.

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

### Amendment — Coding agent connect (2026-12-04)

Grill with Pedro Alano. This replaces the 2026-11-30 creation rule: a fresh Email identity proof (Career Forge password or a new OTP) and a secret shown once.

A **Coding agent connect** is a request the Coding agent opens in her browser, under a name the agent claims. The visit shows the Email identity and the three acts. She clicks Allow in that visit. The Learner agent credential goes only to the Coding agent that opened the visit. She never sees it. It does not expire and it does not refresh. The browser ends on a short confirmation, naming that agent and that email, which she can close. The Coding agent page then lists the name and the time she allowed it.

When she has no Email identity, she signs in and the same visit continues to Allow. Sign out and a later sign-in in that visit continue the same connect, so the pending connect is not the access JWT. Allow grants the credential to the Email identity on the screen. Leaving the visit, refusing, or opening the link on another device grants nothing, and the Coding agent starts again.

The name is a label the agent claims. A second Allow adds another credential, distinguished by the time. When that name is already granted, the visit says she is adding another. She revokes one credential on the Coding agent page. The page has no password, no email code, and no name field. Deleting the entry in the Coding agent leaves the credential alive. A revoked credential fails on the next call.

The three acts are unchanged. So are the locked-Node refusal, the empty list when she has no active forge, Roadmap presence when a tick is marked done, and the rule that Sign out does not revoke a credential.

Considered and rejected in this amendment:

- Keep the fresh password or email code. Rejected: she is already in a browser where Email identity exists, and the second proof is what this amendment removes. The Identity gate still proves the email.
- Return the secret to the open browser session, or show it once. Rejected, as on 2026-11-30: a stolen 90-day access JWT could collect a secret that survives Sign out. The secret is handed only to the Coding agent that opened the visit.
- A code she types into the Coding agent. Rejected, as on 2026-11-30: she clicks Allow in the visit the agent opened.
- A verified registry of Coding agent software. Rejected: the Allow click is the check.
- Revoking by deleting the local client entry. Rejected: only Career Forge kills the credential.
- Starting the connect from the Coding agent page. Rejected: that page lists and revokes.
