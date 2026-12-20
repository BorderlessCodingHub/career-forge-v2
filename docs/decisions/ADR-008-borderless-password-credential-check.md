# ADR-008: Borderless password is credential check only (Career Forge stays IdP)

Linear [CAR-102](https://linear.app/career-forge-v2/issue/CAR-102) asked for “ADR-007”; that number is already [ADR-007](./ADR-007-reference-viewer.md) (Reference viewer). This document is **ADR-008**.

| Field | Value |
|-------|-------|
| **Status** | **Accepted** — grill 2026-09-11 (Founder Engineer) |
| **Date** | 2026-09-12 |
| **Deciders** | Pedro Alano |
| **Linear (v2)** | Epic [CAR-101](https://linear.app/career-forge-v2/issue/CAR-101) · first slice [CAR-102](https://linear.app/career-forge-v2/issue/CAR-102) |
| **Amends** | [ADR-003](./ADR-003-forge-recovery-auth-scaffold.md) · [ADR-005](./ADR-005-identity-gate-product-entry.md) — issuer remains Career Forge; learner *entry method* may be Borderless email+password when flagged. **Amend 2026-09-16 ([CAR-108](https://linear.app/career-forge-v2/issue/CAR-108)):** in password mode a Borderless platform account **is** Career Forge included; do not call `GET members?email=` after sign-in. **Amend 2026-10-09 ([CAR-128](https://linear.app/career-forge-v2/issue/CAR-128)):** password mode includes BASE/PSP from `GET /api/users/profile` only. `borderless_user_id` alone does not include. The Borderless `accessToken` is stored encrypted and used for that read. **Amend 2026-11-06 ([LABS01-199](https://linear.app/borderless-coding/issue/LABS01-199)):** password mode uses Borderless OAuth instead of the email+password proxy. Membership comes from the `id_token` claim `borderless_membership`. The sealed refresh token replaces the stored access token. `POST /auth/signin` returns 410. Spec: [BORDERLESS-OAUTH.md](../product/BORDERLESS-OAUTH.md). |
| **Does not supersede** | `jti` / sign-out (ADR-006), OTP/pilot membership lookup, Operator OTP. Browser carriage of the Career Forge JWT → [ADR-012](./ADR-012-email-identity-session-cookie.md) (grill 2026-12-19). |

---

## Context

Career Forge is the JWT issuer (passwordless email OTP, 2026-08-20). Borderless is membership-only. The platform now exposes `POST https://api.borderlesscoding.com/api/auth/signin` (`email` + `password`). Using that token as the product session would reverse the IdP lock (`BorderlessTokenProvider` stays a stub).

---

## Decision

Career Forge **remains the IdP**. Borderless signin is a **server-side credential check**. The backend calls Borderless, **discards** `accessToken`, and mints the existing CF email JWT (`provider=email`, `jti`). The browser never talks to `api.borderlesscoding.com`.

### Locked table (grill 2026-09-11)

| Topic | Decision |
|-------|----------|
| IdP | Career Forge. Do **not** implement `BorderlessTokenProvider.verify` |
| Audience now | Only people with a Borderless platform account |
| OTP / pilot | Learner IdentityGate = password only when `IDENTITY_METHOD=borderless_password`. Learner `/auth/otp/*` + `/auth/pilot/enter` → **410** in that mode (**CAR-105**, not this ADR’s code). Operator OTP unchanged |
| Existing JWTs | OTP/pilot tokens remain valid until exp/sign-out |
| Identity | Lookup `users.email`. Reuse `external_id`. New users: CF `user-{uuid}`, never Borderless `user.id` as `sub` (**CAR-103/104**) |
| `borderless_user_id` | Persist if NULL; mismatch → refuse |
| `emailVerified: false` | Refuse |
| Membership | **OTP / `pilot_enter`:** still `GET members?email=` after login; unpaid `external` still 402. **`borderless_password` (CAR-108):** do **not** call membership HTTP on sign-in; do not persist a fake `base` label. Entitled when `users.borderless_user_id` is set (plus demo/cost-guard exclude). Pilot list, Stripe, `billing_entitled`, and BASE/PSP label do **not** bypass the password-mode gate. Old OTP/pilot JWTs without `borderless_user_id` → 402 until `POST /auth/signin`. Paid Career Forge plan is a later phase. |
| Profile | Copy `name` → placeholder `display_name` only. Ignore `username` / `careerStage` |
| Borderless down | Timeout 2–3s, 1 retry, then 503. No OTP fallback |
| 401 | Generic “Invalid email or password” |
| Rate limit | CF per email + IP **before** proxy |
| Flag | `IDENTITY_METHOD=borderless_password \| email_otp \| pilot_enter` |
| Legacy | Unset `IDENTITY_METHOD` → `IDENTITY_EMAIL_OTP=true` maps `email_otp`, `false` maps `pilot_enter`. **Never** treat `IDENTITY_EMAIL_OTP=false` as password |
| CF route | `POST /auth/signin` — CF session JSON (**CAR-104**) |
| UI | IdentityGate overlay; Platform-like card; signup modal (**CAR-106**) |

### `GET /auth/identity-mode` (this slice)

| Field | Meaning |
|-------|---------|
| `method` | `email_otp` \| `pilot_enter` \| `borderless_password` |
| `email_otp_required` | **Legacy.** `true` unless `method=pilot_enter`. Password mode stays `true` so old IdentityGate does not fall through to pilot enter before CAR-105/106 |

Do not set `IDENTITY_METHOD=borderless_password` in Labs until CAR-105 + CAR-106 are on `main`. Cutover is ops-only: [DEPLOY-LABS-MANUAL §2.5](../DEPLOY-LABS-MANUAL.md) (CAR-107). Repo examples keep `IDENTITY_METHOD` empty.

---

## Consequences

- Proxy + password UI + 410 OTP shipped in CAR-101 children.
- Labs freeze (`IDENTITY_EMAIL_OTP=false`, empty `IDENTITY_METHOD`) is unchanged: `pilot_enter`.
- **CAR-108:** password-mode Labs cutover uses `MEMBERSHIP_BACKEND=stub`. `BORDERLESS_MEMBERS_*` is **not** a cutover requirement. Access desk membership may stay stale (`Not entitled`) this slice. Cost caps still apply. No operator deny/ban flag.
- **CAR-128:** password mode stores the Borderless `accessToken` encrypted (`BORDERLESS_TOKEN_ENCRYPTION_KEY`) and reads `GET /api/users/profile`. BASE/PSP include. `borderless_user_id` alone does not. OTP / `pilot_enter` still use `GET members?email=`. The browser still never receives the Borderless token.
- **CAR-129:** password mode also stores a Career Forge password (`users.password_hash`). Signup stores the name and password and emails a confirmation link. The session opens when that link is consumed (`users.email_confirmed_at`). Later access uses that password. A replacement uses a different link, only after the email is confirmed. Learner OTP verify stays closed. The Borderless password is unchanged. Both open the same user. A Borderless sign-in on a still-pending signup confirms the email and drops the pending password.
- **LABS01-199:** the Borderless password proxy and the learner profile read are retired. Sign-in is OAuth (`client_secret_basic`, PKCE S256). Career Forge still mints the session. `users.borderless_user_id` is the Borderless `sub`. BASE and PSP include. FREE and STARTER stay `external`. A failed refresh keeps the last label. The Career Forge password stays.

## Related

- [V2-PLAN.md](../V2-PLAN.md) decision #1
- Grill 2026-09-11 · UI grill (IdentityGate / signup modal)
