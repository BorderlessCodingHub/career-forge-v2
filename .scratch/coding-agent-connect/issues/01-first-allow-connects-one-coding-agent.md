# 01: First Allow connects one Coding agent

**What to build:** A Coding agent opens a visit under a name it claims. A learner who already has Email identity sees her email and the three acts, clicks Allow, and gets a confirmation that names the agent and the email. The secret reaches only that Coding agent. The browser never shows it, and a copied access JWT cannot collect it. The Coding agent page lists that credential by name and the time she allowed it, and she can revoke it there. The page no longer asks for a password, an email code, or a name.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [ ] A Coding agent can open a visit under a name it claims
- [ ] A learner with Email identity sees her email and the three acts on that visit
- [ ] Allow ends on a confirmation that names the Coding agent and the email
- [ ] The secret is delivered only to the Coding agent that opened the visit
- [ ] The browser never shows the secret
- [ ] A copied access JWT cannot collect the secret
- [ ] The Coding agent page lists the credential by name and the time she allowed it
- [ ] She can revoke that credential from the Coding agent page
- [ ] The Coding agent page does not ask for a password, an email code, or a name

## Comments

Closed on `coding-agent-connect` at `1c681be`.
