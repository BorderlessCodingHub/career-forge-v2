# ADR-018: The account, when a reminder may be sent, and what the subscription shows

| Field | Value |
|-------|-------|
| **Status** | **Accepted** |
| **Date** | 2026-12-27 |
| **Deciders** | Pedro Alano |
| **Linear** | [LABS01-251](https://linear.app/borderless-coding/issue/LABS01-251) |
| **Builds on** | [ADR-015](./ADR-015-learner-data-control.md) for consent, [ADR-005](./ADR-005-identity-gate-product-entry.md) for access, [ADR-012](./ADR-012-email-identity-session-cookie.md) for the session |

## Context

The approved prototype has three screens the product did not have: My account, Preferences and Subscription. Language, privacy and sign out were in a menu. She could not correct her name or her weekly hours after the diagnosis, choose when a reminder arrives, or see how much of her quota was left.

## Decision

1. **One page for the account.** The avatar opens `/account`, which links to every account screen and holds the language and sign out. The menu is gone.
2. **Preferences edit the profile that exists.** Objective, experience and hours are written to the intake of her last diagnosis, and the next forge reads them. Without a diagnosis only the name and the reminders can change. A Roadmap already forged does not change.
3. **Days and time say when, not how often.** They limit when the existing notice may leave, in her time zone. It is still one e-mail per 7-day pause. No choice means any day and any time, as before.
4. **Consent stays explicit.** Choosing days does not turn reminders on. Turning them off clears nothing else and stops the e-mails. Preferences sends only what she changed in the form, so an old tab does not turn them on again (2026-12-28).
5. **The subscription screen reports, it does not decide.** Plan and quota come from the rules that already allow a forge. Price, renewal and receipts are read from Stripe when the page opens and are not stored. If Stripe does not answer, those fields are absent and the rest of the page works.
   **Amended 2026-12-28.** When the stored state would say she cannot create a Roadmap, and she has a Borderless link, the summary asks Borderless before it answers. So a new member is not sent to the payment page. It asks once at a time for each learner, because each answer replaces the refresh token. If Borderless fails, the stored state holds. Someone who left BASE or PSP still shows as a member until the next forge.
6. **Card and cancellation happen at Stripe.** The page opens the Stripe portal and she returns to the subscription.

## Left out

- **Other connected devices.** The product does not record sessions, and ADR-012 left that out.
- **How she prefers to learn.** Nothing in the product would use the answer.

## Consequences

- Migration `047_reminder_schedule` adds three optional columns to `users`. Its downgrade drops them, and the chosen days are lost.
- The reminder needs `scripts/continuity_sweep.py` to run every hour. A sweep that runs once a day misses most windows. See [DEPLOY-VPS](../engineering/DEPLOY-VPS.md).
- Cancellation has to be enabled in the settings of the Stripe portal.
- The export includes the chosen days, and account deletion clears them.
