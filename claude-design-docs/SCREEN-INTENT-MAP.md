# Screen Intent Map — Career Forge

> Route table + quick reference. Must-match detail: [SCREEN-INTENT.md](./SCREEN-INTENT.md) · Flow: [UX-FLOW.md](./UX-FLOW.md)

---

## Demo flow (canonical — HAC-21)

```
/ → /onboarding → /onboarding/edit → /forge → /forge/complete → /roadmap → [/reference?node=&item=] → /validate/:topic → /roadmap (adaptive)

Recovery (CAR-27/29): / (Continue|View all|New|Forge again) · /forges · /share/:token · /resume/:token (conflict chooser)
```

Breadcrumb: **Goal → Diagnosis → Review → Forge → Explore → Validate** · Recovery: **Continue / forges / share / resume / re-forge**

5-min demo: [CHECKPOINT](../docs/CHECKPOINT.md#demo-script-5-min)

---

## Screen reference table

| # | App route | Prototype hash (legacy) | `data-screen` | Wow? | Must match | Can evolve |
|---|-----------|-------------------------|---------------|------|------------|------------|
| 0 | `/welcome` | `marketing` | `marketing-welcome` | — | CAR-92 honesty: Start diagnosis→`/`; BASE/PSP included + External USD $7/mo copy; no apply/strategy/syllabus modals; Borderless logo wall + mentors; Unsplash testimonials until CAR-93 | pt-BR CAR-37; CAR-93 quotes |
| 0p | `/welcome/plg` | — | `marketing-welcome-plg` | — | EN product-led; first fold stays put; trail/phases/features slide in; forge mock in hero; split-flap plaque; not linked from `/welcome` | Visual polish |
| 0q | `/welcome/premium-a` | — | — (static HTML) | — | CAR-41 bake-off A only; rewrite to `public/premium-landings/a.html`; `noindex`; not linked; **not** the funnel. `/welcome/premium-b` → redirect `/welcome` | Retire A later |
| 0r | `/legal/privacy` · `/legal/terms` · `/legal/security` | — | `legal-privacy` / `legal-terms` / `legal-security` | — | LABS01-142 public legal pages in `cf_locale`; Welcome footer opens them; Terms §6 is the refund text; no cookies or vendors page | Copy polish |
| 0o | `/operator` | — | `operator-login` / `operator-console` | — | Separate Operator OTP; role-filtered desks; Access has the Provider switch plus cost, pilot billing email CRUD/badges, and an Access card; Content annotations plus live Reference host proof queue (preview-confirm-liberate/revoke); no learner/Mentor chrome | Desk polish |
| 0e | overlay | — | `identity-gate-password` | — | ProductEntryGate card (password / OTP / pilot); CF `/auth/signin` when password; product topbar + Welcome-hero backdrop; no `/sign-in` route; Welcome public | Labs ops flag — DEPLOY-LABS-MANUAL §2.5 (CAR-107) |
| 1 | `/` | `goal` | `goal-picker` / `landing-recovery` | — | Headline EN, **4** LLM track cards (`rag-engineer` default), motivation textarea, single CTA; if ≥1 artifact → Continue / View all / New forge; if diagnosis → Forge again from last diagnosis | Card hover, validation toast |
| 1b | `/forges` | — | `forges-list` | — | Scan & open: Open + Rename visible; review sharing/resume/revoke all in ⋯; expiry notice for old links; untitled shows goal_id; optional re-forge CTA | Visual polish |
| 1c | `/share/[token]` | — | `share-readonly` | — | Read-only frozen copy with an expiry; no session adopt | Visual polish |
| 1d | `/resume/[token]` | — | `resume-consume` | — | Conflict chooser when local forges ≠ owner; else adopt; fail on reuse/expiry | Copy polish |
| 1e | `/privacy` | — | — (`data-testid="privacy"`) | — | Study reminders, public links, résumé data, conversations, export, deletion request and receipt | Manual review and unresolved retention terms |
| 2 | `/onboarding` | `diag` | `diagnostic` | — | Chat layout, 4–6 Q thread, recap of goal | Streaming vs batch API |
| 3 | `/onboarding/edit` | `result` ⚠️ | `diagnosis-editable` | — | **Editable** lists, add/remove, CTA **"Generate roadmap"**; also profile-hydrate entry | Drag-reorder, autosave |
| 4 | `/forge` | `forge` ⚠️ | `forge-stream` | **P0** | **Timeline only**, numbered steps, **no graph during stream** | SSE reconnect, scroll |
| 4b | `/forge/complete` | (inline reveal) ⚠️ | `forge-reveal` | **P0** | Items fly into vertical layout; resume copy-once; optional email store | Animation library |
| 5 | `/roadmap` | `roadmap` ⚠️ | `roadmap` | **P0** | Map of zones with lines from real prerequisites; tiles show status, needs and study `x/y`; drawer has the full checklist | Zoom, collapse of zones |
| 5b | `/reference?node=&item=` | — | `reference-viewer` | — | One Node Reference; live allowlist controls preview vs source card; revoke applies without deploy; same checklist command; the way back goes to Study or to the Node | Host-specific adapters after proof |
| 5c | `/learn/[skillId]` | — | — | — | LABS01-222: does not present the skill lesson; leaves for the Roadmap. A Node does not link here | — |
| 5d | `/fundamentals/[goalId]` | — | `fundamentals` | — | LABS01-221 published Goals in catalog order; a Roadmap opens that Goal, other signed-in screens open the first published guide; English and pt-BR | — |
| 6 | `/validate/:topic` | `validate` | `validation` | **P0** | Interview headline, Q progress, ScoreRing result | Question count (3±) |
| 7 | `/roadmap` | `adaptive` | `adaptive-state` | **P0** | Roadmap diff after fail, mentor/AI context | Drawer vs sidebar |

⚠️ = prototype hash reflects **pre-HAC-21** flow/layout — use [SCREEN-INTENT.md](./SCREEN-INTENT.md) for truth.

---

## Deprecated routes

| Route | Replaced by |
|-------|-------------|
| `/onboarding/result` (read-only confirmation) | `/onboarding/edit` |

---

## Per-screen intent (summary)

Full must-match: [SCREEN-INTENT.md](./SCREEN-INTENT.md)

### 0d. Operator console (`/operator`) — CAR-76 / CAR-78 / CAR-79 / CAR-88 / CAR-90 / CAR-139
Separate Operator OTP gate and shell on the Labs origin. Desk tabs are filtered by the
Operator grant; the seat list exposes emails without roles. Access shows the read-only
monthly pool, the Provider switch (current Run provider, last writer only, arm/disarm),
pilot billing email list CRUD, and an email-loaded Access card for Membership,
billing, Stripe lock, and audit. Nothing stored reads as the Direct provider with no
writer. A refused write leaves that choice and shows why. `pilot list` badges distinguish
the shortcut from `billing_entitled`; removing the shortcut never toggles that field.
Editor alone does not open Access.
Content lists the 40 static catalog IDs and edits only title, URL, and publishing state;
git body status is read-only and gates publishing. It also derives pending Reference
hosts from live learner evidence without PII, requires sandbox preview + explicit
confirmation before Liberate, and lists liberated hosts for Revoke. No learner or Mentor chrome.

### 1. Goal Picker (`/`)
Specialization, Express or Personalized, objective, experience and hours.
**Início:** with a trail, `StudioHome` goes on with the active one (`studio-home`). `/?new=1` or no trail: `GoalPicker` (`goal-picker`). A saved diagnosis without a trail: `landing-recovery`.

### 1b. Forges list (`/forges`) — CAR-31
Scan & open hierarchy: **Open** + **Rename** visible; Review sharing / Copy resume / Revoke all public links in page-local **⋯**; untitled default titles display `goal_id`; optional re-forge from profile.

### 1c. Share (`/share/[token]`)
Read-only copy frozen when the link was created. Fetches `GET /public/share/{token}` — no session adopt.

### 1d. Resume (`/resume/[token]`)
Consume resume token; conflict chooser when local forges ≠ owner; else `adoptSession` → `/roadmap`. Fail clearly on reuse/expiry.

### 2. AI Diagnostic (`/onboarding`)
Short diagnostic chat. Exit → editable diagnosis (not forge). Prototype: `screens-flow.jsx`

### 3. Editable Diagnosis (`/onboarding/edit`) ⭐ NEW
User edits/adds/removes strengths, gaps, recommendation. CTA: **"Generate roadmap"**. Also entry after CAR-29 profile hydrate. Replaces read-only confirmation.

### 4. Live Roadmap Forge (`/forge`) ⭐ REDESIGNED
Timeline-only stream, steps 1–N. No graph during generation. Prototype split layout is **legacy**.

### 4b. Animation Reveal (`/forge/complete`) ⭐ REDESIGNED
Stream items animate into vertical roadmap positions. Resume link copy-once; optional email store (no send).

### 5. Vertical Roadmap (`/roadmap`) ⭐ REDESIGNED
Steady state — roadmap.sh-style vertical layout + optional AI sidebar. Reference: [roadmap-sh-vertical-ai-tutor.png](./references/roadmap-sh-vertical-ai-tutor.png)

**Canvas cards:** When `checklist_total > 0`, `SkillNode` shows compact `ChecklistProgress` (`roadmap-node-{id}-checklist-progress`) — `x/y` + thin mint bar only.

**Navigation:** `StudioTopbar`: Home, Roadmaps, Fundamentals, Report, Agents and the avatar, which opens the account. A bar at the bottom on phones.

**Page heading:** the trail is the title; the tag counts validated skills.

**Node panel:** beside the map on desktop, a sheet on phones (Escape closes). State, description, what it needs, study progress, gaps of the last attempt, and the actions. Activities and references are in Study.

**Map:** Numbered stages that fold; Nodes in one stage do not depend on each other. Lines follow `prerequisites`. Each tile also says what it needs.

**Loading:** `skill-map-skeleton`.

### 5b. Reference viewer (`/reference`) — CAR-85 / CAR-86 / CAR-89 / CAR-90
One Node Reference per page, addressed by `node` + `item`. Keeps the Node title,
siblings, and existing `done` control visible. The slot defaults to a source card
with title, hostname, available outcome, and a primary new-tab escape hatch.
Sandboxed iframe previews use the authenticated live allowlist after successful host
proof; revoke restores the source card without deploy. Invalid addresses return to the Roadmap.

### 6. Mentor evidence report (`/report`)
Borderless learning evidence for ambassadors. Entry: **Report** in the navigation.

**Skills list:** study activities and validated mastery side by side (`report-skills`). **Previous history** apart (`report-previous-history`).

**Validation cards:** one per official attempt, with modality, date and grade by criterion; human topic title (`formatNodeTitleForDisplay`); score + status; structured **Mentor summary** (gaps / correct answers / next step) — `data-testid="mentor-report-entry-{node_id}"`.

### 6e. Study (`/study`)
One Node in three columns: steps, reading, assistant. Practice (with the illustrative experiment), Concepts, References, Evidence. Resumes where the learner stopped. Focus mode (F, Escape leaves) hides the navigation. Tutor and Mentor share one panel (`assistant-drawer`) and pause during an official attempt (ADR-014).

### 6f. Account (`/account`, `/account/preferences`, `/account/subscription`)
The avatar opens the account: identity, plan and quota, and links to every account screen, with language and sign out. Preferences: name, objective, experience, hours, and the days and time of a reminder. Subscription: plan, quota, renewal, price and receipts from Stripe; card and cancellation open the Stripe portal (ADR-018).

### 7. Mastery Validation (`/validate/:topic`)
Choice of mock interview, technical interview or practical challenge (`assessment-chooser`), then questions, then the grade by criterion. Only the last two count (ADR-013).

### 8. Adaptive Roadmap (`/roadmap` updated)
Roadmap reacts after an official assessment. A panel beside the map names the Next Node and why (`roadmap-recommendation`). Subtitle + highlighted Node on the map; no mission banner on canvas. Mentor from the map page (`open-mentor`); Tutor from the node drawer or Study. `?adaptive=1` without stored session → silent server fallback.

---

## Status → visual mapping

| Status | Pill color | Roadmap node | User meaning |
|--------|------------|--------------|--------------|
| `bloqueado` | locked / dim | Lock icon + text | Prerequisite missing; early mastery is still possible |
| `recomendado` | accent | Highlight | Study this now |
| `em_estudo` | secondary | Normal | In progress |
| `validar` | evidence | "Open" | Prerequisites met |
| `aprovado` | success | Check + text | Mastery proven; may add "Review recommended" |
| `revisar` | warning | Pulse/amber | Failed validation |

Tokens: [design-tokens.md](./design-tokens.md)

---

## Routes not in MVP UI

Do not add screens without Linear issue + CHECKPOINT update:

- Auth / login / Borderless issuer (CAR-28)
- Email **send** / SMTP (CAR-28 — store-only is CAR-29)
- Admin / turma dashboard
- Multi-track picker (beyond disabled cards)
- Settings / change goal (post-MVP)
- Mid-flight diagnosis interview resume

---

## Verification hooks

Playwright Gate B targets:

- `data-testid="operator-login"` · `operator-console` · `operator-seat-list` · `operator-tab-access` · `operator-tab-content`
- `data-testid="goal-picker"`
- `data-testid="landing-continue"` · `landing-view-all` · `landing-new-forge` · `landing-reforge-profile` · `landing-recovery-fallback`
- `data-testid="forge-row-{public_id}"` · `forge-open-{id}` · `forge-rename-{id}` · `forge-overflow-{id}` · `forge-title-input-{id}` · `forge-title-save-{id}` · `forge-share-{id}` · `forge-revoke-{id}` · `forge-resume-{id}` · `forges-reforge-profile`
- `data-testid="share-node-list"` · `share-error`
- `data-testid="resume-working"` · `resume-conflict` · `resume-keep-local` · `resume-switch` · `resume-error` · `resume-home`
- `data-testid="forge-resume-copy"` · `forge-resume-copy-btn`
- `data-testid="forge-email-store"` · `forge-email-input` · `forge-email-save` · `forge-email-error`
- `data-testid="diagnosis-editable"`
- `data-testid="forge-timeline"`
- `data-testid="roadmap-node-{id}-checklist-progress"` (canvas card compact bar)
- `data-testid="studio-home"` · `data-testid="trail-progress"` · `data-testid="mode-express"` · `data-testid="mode-personalized"`
- `data-testid="roadmap"` · `data-testid="roadmap-focus"` · `data-testid="roadmap-resume"` · `data-testid="roadmap-recommendation"`
- `data-testid="skill-map"` · `data-testid="map-level"` · `data-testid="roadmap-node-{id}"`
- `data-testid="mentor-report"` · `data-testid="mentor-report-entry-{node_id}"`
- `data-testid="skill-map-skeleton"` · `data-testid="node-drawer"` · `data-testid="node-checklist-progress"` · `data-testid="checklist-non-blocking-copy"`
- `data-testid="checklist-task-{id}"` · `data-testid="checklist-reference-{id}"` · `data-testid="open-tutor-drawer"` · `data-testid="validate-node-cta"`
- `data-testid="reference-viewer"` · `reference-return-to-node` · `reference-preview` · `reference-escape-hatch` · `reference-viewer-done-{id}` · `reference-sibling-{id}`
- `data-testid="validation-score"`

See [AGENT-DELIVERY.md](../docs/AGENT-DELIVERY.md).

---

*Last updated: 2026-08-01 — CAR-29 ui-product-sync pass: empty+diagnosis landing + rename title testids*
