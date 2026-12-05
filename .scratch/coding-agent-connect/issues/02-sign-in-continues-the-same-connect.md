# 02: Sign-in continues the same Coding agent connect

**What to build:** The visit stays open when she has no Email identity, and it stays open through Sign out. She signs in, and that same visit shows Allow for the email now on the screen. Allow grants the Learner agent credential to that email. The pending connect is not the access JWT.

**Blocked by:** 01 First Allow connects one Coding agent

**Status:** resolved

- [ ] A visit opened with no Email identity continues after she signs in
- [ ] Sign out during the visit does not abandon the Coding agent connect
- [ ] After she signs in, Allow shows the email now on the screen
- [ ] Allow grants the Learner agent credential to that email
- [ ] The pending connect survives Sign out, so it is not the access JWT

## Comments

Closed on `coding-agent-connect` at `1c681be`.
