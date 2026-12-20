# ADR-012: Email identity session lives in an HttpOnly cookie

The learner browser holds Email identity in the HttpOnly cookie `cf_email_session`. Page script cannot read that JWT. Pytest and curl may still send `Authorization: Bearer`. XSS on the origin can still use the session while the page is open; stopping script from copying the 90-day token is the gain of this decision.

| Field | Value |
|-------|-------|
| **Status** | **Accepted** — grill 2026-12-19. Code landed in [LABS01-249](https://linear.app/borderless-coding/issue/LABS01-249). |
| **Date** | 2026-12-19 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-249](https://linear.app/borderless-coding/issue/LABS01-249) |
| **Glossary** | [CONTEXT.md](../../CONTEXT.md) — **Email identity session**, **Email identity**, **Sign out**, **Operator identity**, **Learner agent credential** |
| **Supersedes (partial)** | [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) browser wire `Authorization: Bearer` for all authenticated REST. Stream ticket stays. [ADR-006](./ADR-006-sign-out-jti-revocation.md) Sign out authenticates by Bearer and wipes only web storage. `jti` denylist and 90-day TTL stay. V2-PLAN decision #14 browser Bearer. [ADR-005](./ADR-005-identity-gate-product-entry.md) “Bearer + stream ticket” for the browser. [ADR-008](./ADR-008-borderless-password-credential-check.md) “Bearer JWT” as the browser session carriage. |

---

## Context

The Email identity JWT sits in `localStorage` (`career-forge.access-token`) and travels as `Authorization: Bearer`. Script on the origin can read that value and reuse it for 90 days from another machine. Operator identity already uses an HttpOnly cookie; that console session is a different identity, with an 8-hour TTL and a path scoped to `/operator`.

HttpOnly stops the script from reading the credential. It does not stop XSS on the origin from calling the API as the learner while the tab is open. Cookie auth also makes the browser send the credential on same-site requests, so CSRF has to be handled. Bearer in a header did not have that property.

## Decision

Career Forge keeps minting the same email JWT (`provider=email`, `jti`, 90-day TTL). The **browser** carries that JWT only as `cf_email_session`. The page never stores it, never reads it, and never sends `Authorization`.

### Locked table (grill 2026-12-19)

| Topic | Decision |
|-------|----------|
| Threat this slice | Stop **exfiltration** of the Email identity JWT. XSS use-on-origin and CSP are a later slice. |
| Scope | Email identity session only. Learner agent credential, share, resume, stream ticket, Operator cookie, Borderless OAuth state cookies stay. |
| Cookie | Name `cf_email_session`. Value = the email JWT. HttpOnly. Secure outside `local`/`test`. SameSite=Lax. Host-only. Path `/career-forge` on Labs; Path `/` in local and test. |
| Browser wire | Cookie only. Same-origin `/career-forge/...` (Labs already; local stops pointing the learner client at `:8000`). |
| Login JSON | Password, confirm, reset, OTP, pilot enter, Borderless exchange, and resume **Set-Cookie** and **omit** `access_token`. Body may keep `external_id` and `expires_in`. |
| Server wire | Cookie **or** Bearer. If both arrive, Bearer wins. `/operator/*` still Operator cookie only and still refuses Email identity. |
| Tests | Pytest mints the JWT in process (`mint_email`). Login HTTP tests assert `Set-Cookie`. No public login flag returns the token to the browser. |
| Session probe | `GET /auth/session` returns identity JSON (`external_id`), never the JWT. Layout loads it once into memory. 401 → Identity gate. No session flag in `localStorage`. |
| CSRF | Cookie-authenticated mutation: `Origin` on the `CORS_ORIGINS` allowlist; if `Origin` is absent, origin of `Referer`; if both absent, 403. Valid Bearer skips this check. Public POST that **opens** a session: if `Origin` or `Referer` is present, it must be allowlisted; both absent (pytest/curl) stays allowed. |
| Conflict | Resume or OTP conflict does not Set-Cookie and does not return a JWT. Server holds a pending adopt for minutes, bound to this browser. Keep local discards it. Switch is a POST that consumes the pending adopt and then Set-Cookie. No conflict → Set-Cookie on that login/consume. |
| Stream ticket | Stays. Mint authenticates with the Email identity session. |
| Sign out | Cookie-authenticated `POST /auth/sign-out`, revoke `jti`, delete `cf_email_session`, wipe `career-forge.*`. This device only. Learner agent credential stays. |
| Logout failure | ADR-006 client cleanup still applies after every confirmed attempt. Redirect only on 204 or 401. Otherwise hide learner content and offer retry in the current document, including after a 10-second timeout. |
| Session ordering | Only the current session generation can apply a probe result or reset its cache. Login and logout supersede earlier probes. |
| Cutover | Forced sign-in. On load, delete `career-forge.access-token`. Already-minted JWTs remain valid as Bearer until expiry or Sign out. No mass `jti` revoke. |
| TTL | Keep 90 days. |

## Considered options

- Keep the JWT in `localStorage` and rely on XSS hygiene alone. Rejected: a 90-day token stays copyable.
- Copy the Operator cookie wholesale (8h TTL, path `/operator`, CSRF = SameSite=Lax only). Rejected: learner session authorizes the product loop for 90 days and must cover `/career-forge` learner routes.
- Cookie-only on the server, including pytest. Rejected for this slice: tests already mint Bearer in process; leaked JWTs remaining valid until expiry is accepted at cutover.
- Return `access_token` in login JSON “for compatibility”. Rejected: script would read the response and HttpOnly would not matter.
- Treat HttpOnly as XSS immunity. Rejected: script on the origin can still call the API with the cookie.

## Consequences

- Local learner traffic must be same-origin so the cookie is sent. Direct `:8000` remains for pytest and curl.
- `hasEmailIdentity()` can no longer decode a JWT in the page. Chrome reads the in-memory session probe.
- OTP conflict today returns the owner JWT in the 409 body. That body must stop carrying a credential.
- Privacy EN/pt-BR say the Email identity session is an HttpOnly cookie that page script cannot read.
- A JWT stolen before cutover still works as Bearer until it expires or is signed out.

## Out of scope (this ADR)

- CSP, sanitizer work, XSS audit
- Shorter Email identity TTL
- Sign out everywhere
- Changing Learner agent credential, share, resume, or stream-ticket product rules
- Operator session CSRF hardening

## Related

- Grill 2026-12-19
- [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) — JWT issuer, stream ticket, artifacts
- [ADR-006](./ADR-006-sign-out-jti-revocation.md) — `jti` denylist
- [ADR-011](./ADR-011-learner-agent-credential.md) — Coding agent is not the browser session
