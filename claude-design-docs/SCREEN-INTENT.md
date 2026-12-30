# Screen Intent — Career Forge

> **Per-screen must-match for agents.** Non-negotiable UX constraints.  
> Flow narrative: [UX-FLOW.md](./UX-FLOW.md) · Route table: [SCREEN-INTENT-MAP.md](./SCREEN-INTENT-MAP.md)

---

## Global rules

- Product UI copy: **English** (CAR-16). Marketing `/welcome` ships EN (CAR-56 Premium B); **pt-BR marketing + chrome** = CAR-37
- Status enum: `bloqueado | recomendado | em_estudo | validar | aprovado | revisar` — never rename without CHECKPOINT + API
- No gamification (confetti, XP, streaks) on **product** UI. Welcome has no confetti (CAR-92). Premium A HTML preview remains theater.
- P0 wow moments must survive: **Forge stream**, **Animation reveal**, **Validation**, **Adaptive roadmap**

---

## 0. Marketing welcome (`/welcome`) — MUST match (CAR-56 · Premium B)

Supersedes CAR-35 screen-intent for this route. Spec lock: CAR-54.

| Constraint | Detail |
|------------|--------|
| Route | `/welcome` under `basePath=/career-forge` — **not** a thin layer replacing `/` |
| Look | Commercial Premium B (slate/orange Vite chrome) via `components/marketing/welcome/` — **not** CAR-34 product tokens / BrandMark on first cutover |
| Language | EN; pt-BR → CAR-37 |
| Conversion | Nav / hero / final primary → Next `Link` `/` · **Start diagnosis** · `data-testid="welcome-cta-start"` (desktop + mobile nav variants). Local B-styled links — do **not** reuse `StartDiagnosisCta` |
| Scenery | No Apply / Strategy / Syllabus modals. Former Apply/Strategy → Start diagnosis `/`. Download Syllabus → `#curriculum` |
| Proof | Logo wall = Borderless employer set (local assets). Mentors = Yuri Pereira / Pedro Alano. Testimonials stay Unsplash until CAR-93. Pricing: one **BASE · PSP included** card + External **USD $7/mo** (popular slot, in-loop copy, not checkout) |
| Font | `Plus_Jakarta_Sans` via `next/font` on Welcome shell only. Product stays Inter |
| CSS | `welcome/welcome.css` imported only from Welcome shell. No Welcome confetti |
| Out | Real Stripe / waitlist / email on Welcome · Google Fonts `<link>` |
| Product `/` | A visitor sees the public Bancada (§1) |
| Hook | `data-screen="marketing-welcome"` · `data-testid="welcome-cta-start"` |
| Redirect | `/welcome/premium-b` → `/welcome` (permanent) |

**Can evolve:** pt-BR (CAR-37); CAR-93 pilot testimonial quotes

Footer legal links open `/legal/privacy`, `/legal/terms`, and `/legal/security`. No signup checkbox and no cookie banner on Welcome.

---

## 0r. Legal pages (`/legal/*`) — MUST match (LABS01-142)

Public. No auth. Locale is `cf_locale` (`en` and `pt-BR`). No `/legal/cookies`, no `/legal/vendors`, no cookie banner.

| Constraint | Detail |
|------------|--------|
| Routes | `/legal/privacy` · `/legal/terms` · `/legal/security` |
| Hook | `data-screen="legal-privacy"` · `legal-terms` · `legal-security` |
| Terms §6 | Refund text lives here: external USD $7/month via Stripe; BASE and PSP are not charged; first external forge is included; amounts already charged are not refunded; the Borderless 7-day cohort window does not apply; cancellation is the Stripe customer portal |
| Privacy | Account, billing ids, learning records, `cf_locale`, access token in `localStorage`, and the named processors only |
| Security | HTTPS in transit, password hashes, Stripe card data, operator access, no method completely secure |
| Cross-links | Terms → Privacy. Security → Privacy. Terms §6 is the refund text |
| Out | Mentorship cohorts, Discord, Vimeo, Google Meet, Appmax, PandaVideo, Go Global, audit-log program, backup program, vendor assessments, certification |

---

## 0b. Marketing welcome PLG (`/welcome/plg`) — MUST match (exploration)

Direct URL only. **Do not** replace `/welcome` or add a chooser there.

| Constraint | Detail |
|------------|--------|
| Route | `/welcome/plg` · `data-screen="marketing-welcome-plg"` |
| Genre | Product-led (Granola rhythm) |
| Must | Split hero + HTML/CSS forge mock **stays on the first fold**; trail / phases / features slide into the remaining viewport; split-flap plaque (audience → phases → features); before/during/after; dark tokens; EN; Start diagnosis → `/` |
| Out | Pricing · email · checkout · fake testimonials · fake logo wall · editorial/offer variants |

---

## 0c. Premium landing preview A (`/welcome/premium-a`) — bake-off only (CAR-41)

Direct URL only. **Do not** link from `/welcome` / `/welcome/plg`. Premium B preview URL redirects to `/welcome` (CAR-56).

| Constraint | Detail |
|------------|--------|
| Route | `/welcome/premium-a` under `basePath=/career-forge` |
| Serve | Next rewrite → committed Vite single-file HTML (`public/premium-landings/a.html`) |
| Fidelity | Pixel clone of `claude-design-docs/premium-landings/a/` including pricing and fake apply/strategy UI |
| Out of funnel | CTAs do **not** go to `/`; Apply/Strategy stay client-only theater; `noindex,nofollow`; title `· preview` |
| Source | [premium-landings/README.md](./premium-landings/README.md) · regenerate A with `make premium-landings` |
| B Vite folder | Frozen history at `claude-design-docs/premium-landings/b/` — not built; living SoT is Next `marketing/welcome/` |

**Can evolve:** keep or retire Premium A later; do not resurrect `b.html`

---

## 0d. Operator console (`/operator`) — MUST match (CAR-76 / CAR-78 / CAR-79 / CAR-88 / CAR-139)

| Constraint | Detail |
|------------|--------|
| Identity | Separate Operator email OTP and `cf_operator_session`; learner JWT/session is not an Operator credential |
| Route | `/operator` under `basePath=/career-forge`; same Next app and Labs origin |
| Shell | Operator-specific lockup and sign out; **no** learner setup/artifact or Mentor chrome |
| Navigation | Desk rooms are tabs **Access \| Content**; hide tabs outside `desks` from `GET /operator/me` |
| Roles | `access` → Access; `editor` → Content; `both` → both, in Access then Content order |
| Seats | Email list is visible from either desk and deliberately omits role/grant labels |
| Access desk | Monthly cost pool is read-only desk chrome; the Provider switch shows the current Run provider (Direct provider when nothing is stored, and no writer) and writes it — last Operator and time only, no click history; a refused arm or disarm leaves the previous choice and shows the missing-key reason; pilot billing email panel lists/adds/removes checkout shortcuts; email lookup opens one Access card with Membership source/override, billing entitlement, Stripe-active lock, and per-learner audit |
| Pilot list | Exact `pilot list` badge on every list row and on a listed learner card; removing a row only revokes the pilot shortcut and never toggles `billing_entitled` |
| Writes | Membership override is `BASE \| PSP \| clear`; billing grant/revoke is disabled while Stripe is active; every change refreshes the audit trail |
| Content desk | Search/filter the 40 repo catalog IDs; edit title, URL, and `published`; git body status is read-only; plus Reference embed proof: pending hosts are grouped from live learner evidence without PII, one sample uses the learner sandbox/referrer policy, explicit visual confirmation gates Liberate, and liberated hosts support Revoke |
| Out | Welcome scenery, third desk, mutable cost controls, impersonation, learner/Mentor file |
| Hooks | `operator-login`, `operator-console`, `operator-seat-list`, `operator-tab-access`, `operator-tab-content`, `operator-cost-strip`, `operator-provider-switch`, `operator-provider-switch-choice`, `operator-provider-switch-writer`, `operator-provider-switch-arm`, `operator-provider-switch-disarm`, `operator-provider-switch-error`, `operator-pilot-email-panel`, `operator-pilot-email-input`, `operator-pilot-email-add`, `operator-pilot-email-{email}`, `operator-pilot-badge-{email}`, `operator-pilot-email-remove-{email}`, `operator-learner-email`, `operator-learner-lookup`, `operator-access-card`, `operator-access-pilot-badge`, `operator-stripe-lock`, `operator-access-audit`, `operator-content-search`, `operator-content-filter`, `operator-content-list`, `operator-content-row-{skill_id}`, `operator-content-body-{skill_id}`, `operator-content-title-{skill_id}`, `operator-content-url-{skill_id}`, `operator-content-published-{skill_id}`, `operator-content-save-{skill_id}`, `operator-embed-queue`, `operator-embed-pending`, `operator-embed-preview-{host}`, `operator-embed-preview-frame`, `operator-embed-preview-confirmed`, `operator-embed-liberate-{host}`, `operator-embed-liberated`, `operator-embed-revoke-{host}` |

---

## 0e. Product identity overlay — MUST match (CAR-106)

| Constraint | Detail |
|------------|--------|
| Surface | `ProductEntryGate` overlay — **no** `/sign-in` route; Welcome public |
| Password layout | Career Forge email, password, Sign in, Forgot, Don’t have an account? Sign up. Divider, then outlined **Continue with Borderless** (BrandMark + label) opens the Borderless password form. CF tokens. No GitHub/Google OAuth. No EN/PT radio. English |
| Chrome | Same product topbar bar as the artifact and setup headers: `BrandLockup` (28px) once, then the locale; the way back to the Bancada sits over the title. No trail title, no mentor report. Logo not in the card. Backdrop = Welcome hero (`bg-slate-950` + indigo dots + soft blobs). Shared by OTP/pilot and password |
| Forgot | Career Forge forgot stays on the card. Borderless `forgot_password_url` from identity-mode, new tab; hide if empty |
| Sign up | Career Forge sign-up stays on the card. Borderless sign-up is a modal (does not navigate immediately); primary opens Borderless signup `_blank`; secondary closes modal |
| API | Career Forge password: `POST /auth/account/signin`. Borderless password: `POST /auth/signin` |

**Can evolve:** Labs ops sets `IDENTITY_METHOD=borderless_password` ([DEPLOY-LABS-MANUAL §2.5](../docs/DEPLOY-LABS-MANUAL.md) · CAR-107). Repo default stays empty.

---

## 1. Goal Picker — MUST match

| Constraint | Detail |
|------------|--------|
| Headline | *"Where do you want to go?"* |
| Subhead | Optional — keep minimal; no long explanatory paragraph required |
| Cards | **Four** v2 LLM tracks (all active): `rag-engineer`, `agent-engineer`, `llm-evals`, `fine-tuning` — labels from `CAREER_GOALS` in `onboarding-data.ts` |
| Default | The specialization she follows; else `rag-engineer` |
| Diagnosis | **Express** (hours required, at most one question) or **Personalized** (up to two rounds) — ADR-016 |
| Entry | A visitor at `/` sees the Bancada with **Sign in** (`visitor-sign-in`). Create, Skip or Sign in opens the identity screen, with a way back to the Bancada. From Create or Skip she lands on the form with her specialization; from Sign in, on Início |
| Bancada | A new trail opens with an illustrative experiment (`bench`), labeled as an example; **Skip** goes to the form. Nothing in it is sent or graded |
| Layout | Art and title beside one form; one column on phones |
| Motivation | Required in happy path — feeds downstream AI |
| CTA | Single primary action to onboarding |
| Início, no trail | `first-trail`: "Your first roadmap", **Open the bench** (`landing-new-forge`) and, with a saved diagnosis, **Resume diagnosis** (`landing-reforge-profile`) |
| Início | With a trail, `/` goes on with the active one (`landing-continue`), links to the map and to `/forges` (`landing-view-all`), and offers a new trail (`landing-new-forge`) |

**Can evolve:** hover states, validation toast, animation library

---

## 1b. Forge recovery surfaces (CAR-27/29) — MUST match

| Constraint | Detail |
|------------|--------|
| `/forges` | One card per trail with its art, validated skills and study progress: primary **Open** + **Rename**; Review sharing / Copy resume / Revoke all public links in page-local **⋯** overflow; sharing requires the exact preview and an expiry; the new address stays on screen; a trail without a name shows its specialization in her language; only the active trail has the filled button; active badge; optional re-forge from profile when diagnosis exists |
| Share | App route `/share/[token]` (read-only copy of approved titles, approvals and expressly selected evidence, subject to expiry and withdrawal); API `GET /public/share/{token}` — **never** adopts owner session |
| Privacy | `/privacy`, from the account: study reminders (off by default), public links, résumé data, conversations, export, deletion request and completed receipt |
| Resume | App route `/resume/[token]`; API `POST /public/resume/{token}` — if local forges exist for a **different** `external_id` → chooser (**Keep local** / **Switch to resume**) before `adoptSession`; else auto-adopt → roadmap; second use / expiry must fail clearly |
| Forge complete | Resume link **copy once** after reveal (`forge-resume-copy`); optional email store (`forge-email-store`) — **no SMTP** |
| Landing / forges | When `GET /me/profile` has diagnosis → **Forge again from last diagnosis** (`landing-reforge-profile` / `forges-reforge-profile`) — hydrate session → `/onboarding/edit` or forge from profile; **New from scratch** still → GoalPicker + interview |
| Copy | English and Portuguese |
| Forbidden | Silent overwrite of conflicting local sessions; email **send** (CAR-28); mid-flight interview resume |

---

## 2. Onboarding diagnostic — MUST match

| Constraint | Detail |
|------------|--------|
| Feel | Focused diagnostic — **not** open-ended ChatGPT |
| Layout | **Pill/balloon rounds** — multiple questions shown together per round |
| Rounds | Personalized: up to 2 rounds, chosen by the model. Express: at most one question ([ADR-016](../docs/decisions/ADR-016-express-diagnosis.md)) |
| Input | Each pill has its own textarea — **not** one-at-a-time chat bubbles; explicit short negative answers like "Nothing." are valid signal |
| Progress | Step indicator + round counter (e.g. Round 2/3) |
| Recap | Goal + motivation from step 1 visible in sidebar |
| Exit | Transitions to **editable diagnosis** — not forge directly |

**Can evolve:** streaming vs batch API, exact question count (4–6 total)

**Forbidden:** Linear chat bubble UX (one question → one reply → next question)

---

## 3. Editable diagnosis — MUST match ⭐ NEW

| Constraint | Detail |
|------------|--------|
| Purpose | User **corrects** AI understanding before forge |
| Edit | Each list item editable inline |
| Add | User can add items to strengths / gaps / recommendation |
| Remove | User can remove items |
| Profile badge | e.g. "Beginner with a JavaScript foundation" |
| Evidence callout | Evidence-based assessment — no fake "done" |
| Soft gate (CAR-15) | When `soft_gated` → **Lean roadmap** status banner (`soft-gate-warning`) with API copy; **does not** replace CTA or block forge |
| CTA | **"Generate roadmap"** — explicit forge trigger |
| Forbidden | Read-only confirmation with passive "View my roadmap" dead-end; hard-blocking soft gate on this screen |

**Can evolve:** drag-reorder, autosave, sidebar vs full page

---

## 4. Live Roadmap Forge — MUST match ⭐ REDESIGNED

| Constraint | Detail |
|------------|--------|
| Layout | **Timeline only** — full width or centered column |
| During stream | **NO skill graph, NO map, NO split panel** |
| Steps | Numbered 1, 2, 3, 4… (or N) **only during generation** |
| Event types | `reasoning_delta`, `artifact_found`, `decision` visual language; `artifact_found` may include formatted summaries, official source cards, planner/evaluator verdicts |
| Feedback | Sequential timeline items — **no generic spinner as primary UX** |
| Header | "Forging your personalized roadmap" + elapsed / steps |
| Soft gate (CAR-15) | Optional lean warning at entry (`soft-gate-warning-forge`) when below bar — status only; timeline stream unchanged |
| Exit | On `graph_ready` → show manual **"View roadmap"** CTA → animation reveal |

**Can evolve:** SSE reconnect, scroll auto-behavior, skip control

**Forbidden:** Right-panel graph skeleton filling during stream (old paradigm)

---

## 5. Animation reveal — MUST match ⭐ REDESIGNED

| Constraint | Detail |
|------------|--------|
| Transition | Skills appear one by one in a list |
| Result | The trail is ready; the map opens next |
| Feel | Premium completion — **no confetti** |
| Next | Auto or CTA → `/roadmap` steady state |
| Post-reveal (CAR-27/29) | Resume link **copy once** (`forge-resume-copy`); optional email store (`forge-email-store`) — store only, no send |

**Can evolve:** Framer Motion vs CSS, duration, stagger timing

---

## 6. Skill map (steady state) — MUST match ⭐ ARTIFACT MODE (HAC-25)

| Constraint | Detail |
|------------|--------|
| App mode | **`artifact`** — finished personalized roadmap.sh page; distinct from **`setup`** (onboarding + forge) |
| Layout | Numbered stages that fold; Nodes in one stage do not depend on each other; lines from real `prerequisites`; on phones each tile says what it needs; the Node panel beside the map |
| Reference | [roadmap-sh-reference-full.png](./references/roadmap-sh-reference-full.png) · [roadmap-sh-vertical-ai-tutor.png](./references/roadmap-sh-vertical-ai-tutor.png) |
| Chrome | **No** onboarding stepper (01 Goal … 07 Adaptation); **no** fixed progress/evidence/mentor sidebar |
| Navigation | `StudioTopbar` with four destinations, Agents and the avatar, which opens the account; bottom bar on phones |
| Page heading | The trail is the `<h1>`; the tag counts validated skills. One panel holds the only filled button |
| Canvas nodes | **Uniform** Borderless purple cards — status in text (open, locked, validated, review, recommended next) + compact **study** progress (`x/y` + mint bar) when checklist items exist; the **grade** stays in the **Node panel** only |
| Interaction | **Click node** → panel beside the map (sheet on phones, Escape closes): state, description, what it needs, study progress, gaps, CTA **Open module**, then **Validate mastery**, which opens the choice of modality |
| Personalization | The Roadmap reacts to official assessments only; the grade stays in the drawer |
| Forbidden | Forge streaming as steady state; MissionBanner hero on artifact canvas; status-colored node grid |

**Can evolve:** drawer width, reference API, full AI tutor panel vs mini chat

---

## 6b. Reference viewer (`/reference`) — MUST match (CAR-85)

| Constraint | Detail |
|------------|--------|
| Identity | ProductEntryGate; Reference belongs to the learner's current Roadmap |
| Address | `/reference?node=<node_id>&item=<reference_id>` — never raw external URL |
| Context | Node title, selected Reference, sibling References (one preview slot), explicit return to Study or to the Node on the map |
| Progress | Existing Reference checklist checkbox; opening does **not** imply `done` and no “opened” event is persisted |
| Default slot | Source card: Reference title, source hostname, available `outcome` or honest fallback copy, and primary **Open original** action in a new tab |
| Preview | Sandboxed iframe only for a domain returned by the authenticated live allowlist GET; allowlisted embeds keep the escape hatch visible and revoke takes effect without deploy |
| Invalid | Missing/unknown Node, item, or unsafe URL → `/roadmap`; no empty viewer |
| Forbidden | Backend probing/proxying/scraping/extracting third-party content; merging with `/learn`; Live Forge sources; top-level navigation to the host |
| Hooks | `reference-viewer`, `reference-return-to-node`, `reference-source-card`, `reference-source-host`, `reference-preview` (allowlisted only), `reference-escape-hatch`, `reference-viewer-done-{id}`, `reference-sibling-{id}` |

---

## 6c. Old skill lesson (`/learn/{skill_id}`) — absent (LABS01-222)

| Constraint | Detail |
|------------|--------|
| Node | Does not offer the skill lesson. Validate mastery stays |
| Address | Opening `/learn/{skill_id}` does not present that lesson. It leaves for the Roadmap |
| Reading | Fundamentals, from the signed-in top bar |

---

## 6d. Fundamentals (`/fundamentals/{goal_id}`) — MUST match (LABS01-221)

| Constraint | Detail |
|------------|--------|
| Identity | Email identity. ProductEntryGate. A subscription is not required |
| Address | Inside a Roadmap, that Roadmap's Goal. On the forges list, and on any signed-in screen that is not a Roadmap, the first published guide. Welcome has no entry |
| Layout | Published Goals on the left, in catalog order; the open guide in the center; that guide's sections on the right. Opening another Goal does not change the Roadmap |
| Body | Git-owned English or pt-BR edition. A YouTube URL in the body plays in the page. Display `\[...\]` and inline `\(...\)` render as formulas. A missing edition is the other language |
| Absent | A Goal with no edition is not in the list and is not readable |
| Out | A public page, a Node link |

---

## 6e. Study (`/study`) — MUST match (LABS01-251)

| Constraint | Detail |
|------------|--------|
| Purpose | Study one Node, on any Roadmap of the learner, and resume where she stopped |
| Sections | Practice, Concepts, References, Evidence. Practice comes first |
| Practice | The Node's decision, its exercises, the lab when a chapter has one, and the request to copy to her editor |
| References | Opening one does not mark it as studied |
| Evidence | Optional and private. The Tutor reads only what she ticks |
| Focus mode | Hides the topbar. The page keeps the way back |
| Assistants | One panel. Tutor for the Node, Mentor for the Roadmap. Paused during an official attempt, with a way back to it and a way to leave it |

**Forbidden:** help in an official attempt, a commented solution she did not ask for, a Mentor suggestion that changes the Roadmap

---

## 7. Mastery validation — MUST match

| Constraint | Detail |
|------------|--------|
| Choice first | `/validate?node=` shows three cards: mock interview, technical interview, practical challenge. Each says whether it counts before it starts |
| Before answering | Official: the 70/100 cutoff and the criterion of each question are visible |
| Flow | Question card + textarea + submit. Enter does not submit in a challenge |
| Result | ScoreRing, status pill, grade by criterion, got right / improve / next step |
| After mastery | A grade below 70 says the mastery stays and a review is suggested |
| Mock interview | Result reads as practice. Never "Passed" or "Review" |
| Mentor summary | Collapsible optional block |

**Can evolve:** question count (3±), retry copy, wizard vs single page

---

## 8. Adaptive roadmap — MUST match

| Constraint | Detail |
|------------|--------|
| Trigger | Failed official assessment → node `revisar`, or **Validated · Review recommended** when already approved |
| Recommendation | One panel beside the map: the Next Node and why. Other open Nodes stay available |
| Visual | Failed topic amber/pulse; priority bump visible |
| Mission | Gap context on validation result + highlighted Node on the map — **no** mission banner on artifact canvas |
| Mentor | Contextual plan referencing **specific** failed validation |

**Can evolve:** drawer vs AI sidebar extension (P1 HAC-13)

---

## 9. Mentor evidence report (`/report`) — MUST match

| Constraint | Detail |
|------------|--------|
| Entry | **Report** in the navigation → `/report` |
| Goal | Human career goal label from `CAREER_GOALS` map (`formatGoalForDisplay`) — **never** raw slug (`rag-engineer`) |
| Topic headline | Human-readable title — **never** raw slug (`node-1-…`) as primary label; `formatNodeTitleForDisplay` fallback humanizes hyphens |
| Skills list | `report-skills`: study activities and validated mastery side by side, per Node |
| Previous history | `report-previous-history`: records that fit no single Roadmap, apart from the rest |
| Validation card | One per official attempt, with modality, date and grade by criterion. Score + status pill; **`mentor-report-entry-{node_id}`** |
| Mentor summary | Structured sections — **Main gaps** (bullets), **Positive evidence** (bullets when present), **Next step** (intervention callout) — not a single dense paragraph |
| Legacy rows | When structured fields empty, split cleaned `mentor_summary` into short lines (strip `(node-id)` parenthetical) |
| Forbidden | Showing internal `node_id` as the topic title; wall-of-text mentor resume |

**Can evolve:** export PDF, filtering by validation date

---

## Verification hooks (Playwright Gate B)

| Screen | `data-testid` |
|--------|---------------|
| Operator console | `operator-login` · `operator-console` · `operator-seat-list` · `operator-tab-access` · `operator-tab-content` · `operator-cost-strip` · `operator-provider-switch` · `operator-provider-switch-choice` · `operator-provider-switch-writer` · `operator-provider-switch-arm` · `operator-provider-switch-disarm` · `operator-provider-switch-error` · `operator-pilot-email-panel` · `operator-pilot-email-input` · `operator-pilot-email-add` · `operator-pilot-email-{email}` · `operator-pilot-badge-{email}` · `operator-pilot-email-remove-{email}` · `operator-learner-email` · `operator-learner-lookup` · `operator-access-card` · `operator-access-pilot-badge` · `operator-stripe-lock` · `operator-access-audit` · `operator-content-search` · `operator-content-filter` · `operator-content-list` · `operator-content-row-{skill_id}` · `operator-content-body-{skill_id}` · `operator-content-title-{skill_id}` · `operator-content-url-{skill_id}` · `operator-content-published-{skill_id}` · `operator-content-save-{skill_id}` |
| Goal picker | `goal-picker` · `goal-{id}` · `mode-express` · `mode-personalized` · `weekly-hours-select` · `start-diagnosis` |
| Início | `studio-home` · `trail-progress` |
| Landing recovery | `landing-continue` · `landing-view-all` · `landing-new-forge` · `landing-reforge-profile` · `landing-recovery-fallback` |
| Forges list | `forge-row-{public_id}` · `forge-open-{id}` · `forge-rename-{id}` · `forge-overflow-{id}` · `forge-title-input-{id}` · `forge-title-save-{id}` · `forge-share-{id}` · `forge-revoke-{id}` · `forge-resume-{id}` · `forges-reforge-profile` |
| Share read-only | `share-node-list` · `share-error` |
| Resume consume | `resume-working` · `resume-conflict` · `resume-keep-local` · `resume-switch` · `resume-error` · `resume-home` |
| Forge complete resume | `forge-resume-copy` · `forge-resume-copy-btn` |
| Forge complete email | `forge-email-store` · `forge-email-input` · `forge-email-save` · `forge-email-error` |
| Editable diagnosis | `editable-diagnosis` · `diagnosis-premises` · `generate-roadmap` |
| Forge timeline | `forge-timeline` |
| Vertical roadmap | `vertical-roadmap` |
| Reference viewer | `reference-viewer` · `reference-return-to-node` · `reference-source-card` · `reference-source-host` · `reference-preview` (allowlisted only) · `reference-escape-hatch` · `reference-viewer-done-{id}` · `reference-sibling-{id}` |
| Map | `skill-map` · `map-level` · `roadmap-node-{id}` |
| Mentor report | `mentor-report` · `mentor-report-entry-{node_id}` |
| Validation score | `validation-score` |

---

*Last updated: 2026-08-03 — CAR-15 ui-product-sync: soft-gate lean warning on edit + forge*
