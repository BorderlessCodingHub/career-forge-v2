# ADR-011: Learner agent credential

| Field | Value |
|-------|-------|
| **Status** | **Accepted** — grill 2026-11-30 · **Amend 2026-12-04:** Coding agent connect replaces the fresh email proof · **Amend 2026-12-06:** the client connects by MCP and holds the credential · **Amend 2026-12-12:** a fourth act returns a skill for the Next Node · **Amend 2026-12-26:** revoke all, and no grant while account deletion is pending |
| **Date** | 2026-11-30 |
| **Deciders** | Pedro Alano |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md) — **Learner agent credential**, **Coding agent**, **Coding agent connect**, **Roadmap presence** |
| **Extends** | [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) one active Roadmap · [ADR-005](./ADR-005-identity-gate-product-entry.md) Email identity and paywall · [ADR-006](./ADR-006-sign-out-jti-revocation.md) Sign out kills the browser JWT only |

---

## Context

A learner wants her Coding agent (Cursor, Claude Code, or another client on her machine) to read her Roadmaps and update her progress. The browser session is a Career Forge access JWT. That JWT lasts 90 days and can start diagnosis and forge. Sign out exists to kill a stolen one. Progress on a Roadmap is the checklist of Tasks and References. Node status and mastery move when she forges and when she validates mastery.

## Decision

Career Forge exposes a remote MCP endpoint on the same deploy as the API. The Coding agent connects to that URL with a **Learner agent credential**.

She grants the credential through a **Coding agent connect** (amendment 2026-12-06). The Coding agent page shows four commands, for Cursor, Claude Code, Codex, and OpenCode. Each command adds this site's MCP URL to that client's user-level config and does not replace the servers she already has. The client opens the browser. The visit shows her Email identity and the four acts below. She allows it, and the browser returns to that client. The credential exists once that client has it. She never sees the secret. Career Forge stores only a hash. The client holds the credential until she revokes that one. A second allow is another credential. Sign out does not revoke it. The page lists and revokes. It is available with Email identity before the first forge. MCP is the only door for the four acts.

The credential allows four acts, and no others:

1. List her saved Roadmaps: title, goal, which one is active, and when it was forged. The list does not switch the active Roadmap.
2. Read the active Roadmap as the product shows it: status, mastery, Tasks, References, prerequisites, and outcomes, including each item's id.
3. Mark or unmark one Task or one Reference on a Node that is not locked. One item per call.
4. Receive a skill that teaches the Next Node. The Next Node is the first Node on the active Roadmap that is neither approved nor locked. The tool takes no arguments. Career Forge fills a fixed skill and does not call a model. The Coding agent writes one markdown lesson in a directory she names. The act does not mark a Task or a Reference, change Node status, or run Validate mastery. Without an active Roadmap, without a Next Node, or when that Node has no Tasks, the tool returns no skill. A credential she has already allowed can call this act.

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

### Amendment — the client connects by MCP (2026-12-06)

Grill with Pedro Alano. This replaces the 2026-12-04 handshake: a prompt the model follows, a name the model claims, a secret the model polls, and a confirmation Career Forge keeps open after Allow.

The Coding agent page shows four commands and no prompt. Cursor, Claude Code, Codex, and OpenCode. Each command adds this site's MCP URL to that client's user-level config. It does not replace the servers she already has. The config carries the URL only. She can copy a command while signed out. The list and revoke still require Email identity.

The client opens the browser visit. The visit shows the Email identity and the three acts. She clicks Allow. The browser returns to that client, and that return is the handoff. The Learner agent credential exists once the client has finished it. She never sees it. If she leaves, refuses, opens the visit on another device, or the browser never returns, nothing is granted and there is no row to revoke. Career Forge does not keep a confirmation open after Allow. The client tells her the tab can close.

The row is named for the client: Cursor, Claude Code, Codex, or OpenCode, plus the time she allowed it. Another client that finishes Allow is also granted one, under the name it registered. A second Allow of the same name is another credential, told apart by the time. When that name is already granted, the visit says she is adding another. She does not type a name. The page has no password and no email code.

The credential does not expire. The client refreshes a short-lived access, about one hour, for that same credential, without a new Allow. She never sees the access or the refresh. Revoke kills the credential on the next call, including an access already issued. Sign out does not revoke it. Removing the local server entry does not revoke it. A stolen 90-day access JWT cannot read the credential off the page. It can only complete an Allow that a Coding agent has already opened.

MCP is the only door for the three acts. The prompt, the polled secret, and the HTTP `/agent` routes are not a second path. The page still lists and revokes.

The three acts are unchanged. So are the locked-Node refusal, the empty list when she has no active forge, Roadmap presence when a tick is marked done, the rule that the credential is available before the first forge, and the rule that Sign out does not revoke a credential.

Considered and rejected in this amendment:

- Show the secret in the browser for her to paste into a config file, or into the chat so her AI writes the file. Rejected, as on 2026-11-30 and 2026-12-04: a stolen 90-day access JWT could collect a secret that survives Sign out, and the chat would hold it.
- One shared secret copied from one Coding agent to another. Rejected: each Allow is the credential that client holds.
- One `mcp.json` for every client. Rejected: each client has its own user-level config.
- Document Cursor only. Rejected: the page documents Cursor, Claude Code, Codex, and OpenCode.
- An allowlist of those four. Rejected: the page documents four. Any client that finishes Allow receives a credential.
- Keep a Career Forge confirmation after Allow. Rejected: the client receives the credential by the browser returning to it.
- Keep the HTTP `/agent` door beside MCP. Rejected: that door is the handshake the prompt was performing.
- A credential that does not refresh, held in a file the model writes. Rejected: these clients stay connected by refreshing until she revokes. The credential itself still does not expire, and she still never sees it.

### Amendment — teach the Next Node (2026-12-12)

Grill with Pedro Alano. This adds a fourth act. The earlier acts stay.

`teach_next_node` returns a skill for the Next Node, the first Node on the active Roadmap that is neither approved nor locked. The tool takes no arguments. Career Forge fills a fixed template with that Node's id, title, Tasks, References, her language, and the client name on the credential. It does not call a model. The Coding agent writes one markdown lesson in a directory she names, one section per Task, and cites only References it could read. Prerequisites stay assumed. The lesson does not mark a Task or a Reference, change Node status, or run Validate mastery.

Without an active Roadmap, without a Next Node, or when that Node has no Tasks, the tool returns no skill. A credential she has already allowed can call this act when it ships. The Allow screen lists four acts.

Considered and rejected in this amendment:

- Career Forge writes the lesson, in HTML or as a canvas. Rejected: her Coding agent writes one markdown file. A canvas is an extra view of that same lesson on Cursor when that client has one.
- A series of short lessons. Rejected: one lesson covers the Node.
- The tool marks Tasks done as she studies. Rejected: ticking stays the checklist act.
- The agent chooses the Node. Rejected: the Next Node is the one the product already names.
- A new Allow before an existing credential can teach. Rejected: the skill is the Next Node from the Roadmap she already let the agent read.

## Amendment 2026-12-26 — revoke all (LABS01-251)

The learner can revoke every Learner agent credential at once. The same act ends any connect visit still in progress, so a code allowed earlier cannot become a credential afterwards. An account deletion request does the same and blocks new grants. Revoking one credential still leaves the others.

## Amendment 2026-12-26 — a chosen Node (LABS01-251)

`teach_next_node` accepts an optional `node_id`. The learner can ask to study any Node that is not locked. The study page gives her the sentence to copy. The Next Node stays the same. A locked Node is refused. This replaces "the agent chooses the Node", rejected above: the learner chooses it.

`set_checklist_item` requires the `roadmap_id` that `read_roadmap` returned. When it is missing or is not the active Roadmap, nothing is marked and the agent is told so.

Each credential shows a short code, when it was allowed and when it was last used, so two grants of the same client can be told apart.

## Amendment 2026-12-26 — a Node without Tasks (LABS01-251)

`teach_next_node` also returns a skill for a Node that has no Tasks. The lesson then has one section per outcome of the Node or, without outcomes, one for its title. The study page proposes an exercise for the same Nodes, so both doors agree. This replaces "when that Node has no Tasks, the tool returns no skill" above.

## Amendment 2026-12-28 — an official attempt pauses the lesson (LABS01-251)

While the learner has an official attempt open, `teach_next_node` returns no skill, and the other acts return no criteria. See [ADR-014](./ADR-014-study-and-assistance.md) §5.
