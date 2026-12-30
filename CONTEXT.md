# Career Forge

Adaptive learning context for Borderless BASE & PSP learners: diagnose starting point, forge a live roadmap, validate mastery before progression.

## Language

### Product & audience

**Career Forge**:
The product — an adaptive learning system that diagnoses, forges a live roadmap, and validates mastery.
_Avoid_: LMS, course catalog, bootcamp, career coach app

**BASE & PSP learner**:
The only intended audience: Borderless BASE and PSP students across the experience spectrum.
_Avoid_: career changer (generic), general public, “anyone learning AI”

**LLM track / goal**:
One of four destination paths: RAG engineer, agent engineer, LLM evals, fine-tuning. Starting a Roadmap on a track requires Email identity, not Entitlement. A visitor may pick one on the Bancada.
_Avoid_: Backend / Frontend / Data (legacy prototype goals)

**Studio** (UI: *Studio* / *Estúdio*):
The learner area of Career Forge: Home, Roadmaps, Study, assessments, Fundamentals, Report and the account. Welcome, legal pages and the Operator console are outside it.
_Avoid_: a second product, dashboard, Welcome

**Bancada** (UI in English: *Bench*):
The illustrative experiment of a specialization. It is the first screen of a visitor, it opens a new Roadmap, and a compact one sits in Study. Its numbers are fixed examples and say so. It asks for no account, calls no model, gives no grade and is not read by the Diagnosis.
_Avoid_: Diagnosis, mock interview, official assessment, lab (Fundamentals), Welcome

### Loop

**Diagnosis**:
What maps where the learner is before any Roadmap is forged. She chooses **Express**, which uses what she declares and asks at most one question, or the **personalized interview**, of up to two rounds. Both end in a proposed profile that she corrects and confirms.
_Avoid_: onboarding quiz, static form, CTRR (internal rubric name — ban from marketing)

**Live Roadmap Forge**:
The named P0 feature: watching the roadmap take shape in real time for this learner.
_Avoid_: syllabus generator, PDF plan, “AI curriculum”

**Forge** (verb):
To generate that live roadmap for a chosen goal.
_Avoid_: build course, generate syllabus

**Roadmap**:
The adaptive skill path artifact the learner follows and that reacts to evidence.
_Avoid_: trail (except metaphor inside Live Roadmap Forge copy), skill graph (engineering), SSE

**Validate mastery** / **mastery validation**:
AI-backed checks that confirm what the learner can do; passage depends on evidence, not XP years.
_Avoid_: quiz for grades, certificate exam, job guarantee

**Official assessment**:
A technical interview or a practical challenge. Only these two record an attempt and can validate mastery. The cutoff is 70 out of 100.
_Avoid_: test, exam, mock interview

**Mock interview**:
Free practice on a Node. It gives feedback and never changes a grade, the history or the Roadmap.
_Avoid_: validation, official attempt

**Review recommended**:
A mark on an approved Node after a later official attempt fell below the cutoff. The approval and the best grade stay.
_Avoid_: failed, revoked, locked again

**Previous history**:
Records from before each Roadmap kept its own, whose Node is on more than one Roadmap or on none.
_Avoid_: archive, lost history

**Study**:
Work on one Node: practice, concepts, References and evidence. The Roadmap keeps where the learner stopped. It never changes a grade.
_Avoid_: lesson, course, validation

**Evidence**:
An optional, private record of what the learner built on a Node: an explanation, code, a result or a link. The Tutor reads it only when she picks it for a message, and a shared link shows it only when she ticks it.
_Avoid_: submission, proof, portfolio, official attempt

**Résumé data**:
What was read in the résumé and the learner confirmed: skills, roles, education, excerpts, years. The file and its text are never kept.
_Avoid_: CV, attachment, résumé file

**Tutor**:
The assistant for one Node. The learner chooses a hint, an example or a commented solution.
_Avoid_: Mentor, Coding agent, chatbot

**Mentor**:
The assistant for one Roadmap. It suggests reviews with their reason and changes nothing.
_Avoid_: Tutor, Borderless mentor (a person)

**Paused assistance**:
Tutor and Mentor stay silent, and a Coding agent receives no lesson, while the learner has an official attempt open. The agent can still list and read her Roadmaps and mark items.
_Avoid_: blocked, proctoring

**Product loop**:
Goal → diagnosis → forge → roadmap → validate → report. Requires Email identity. Not Welcome, the Bancada, share, or resume.
_Avoid_: calling Welcome part of the loop; “the app” as if marketing were inside it

### Roadmap artifact

**Node**:
One skill step on a learner's Roadmap, with status, tasks, and references.
_Avoid_: lesson, card, module, graph vertex (engineering)

**Next Node**:
The first Node on the Roadmap, in its order, that is neither approved nor locked.
_Avoid_: focus gap, the Node they last opened, a later review ahead of an earlier step

**Task**:
A practice item on a Node. Completing it is a checklist act, not opening a URL.
_Avoid_: homework, assignment, reference

**Reference**:
A pointed study source on a Node (title + URL). It is a checklist item. Opening it is not the same act as marking it done. It is not Fundamentals and not a Forge source.
_Avoid_: resource (forge-internal), link, bookmark, blog post, learn page, forge timeline source

**Video Reference**:
One English video Reference on a Node, 4 to 20 minutes, attached after the Roadmap exists by a single search per forge. Any channel may supply it. Official docs References still win when equal. Not Fundamentals.
_Avoid_: YouTube (mechanism), Short, a second video on the same Node, Live Forge timeline card

**Reference viewer**:
The dedicated in-product page (`/reference`) that shows **one** Reference, addressed by Node + Reference item — never by the raw external URL. Entry: NodeDrawer, Study or that URL. Not tutor, mentor, or Live Forge timeline. Chrome: Node title, this item's `done` control, and the Node's other References (switching replaces the slot). A CTA returns to that Node where she came from, the Roadmap or Study. Opening is not `done`. Embed is best-effort; refused hosts get an Escape hatch. Bad or missing address returns the learner to the Roadmap — no empty viewer.
_Avoid_: iframe (mechanism), in-app browser, overlay as the primary surface, Fundamentals, `?url=` (generic browser)

**Escape hatch**:
The control that opens the host in a new tab when embed is refused or the learner wants the real site. It does not mark the Reference done and does not replace Career Forge.
_Avoid_: top-level navigate to the host, “open in app browser”

**Forge source**:
A research hit on the Live Roadmap Forge timeline: a title, a URL, and a snippet. Forge search that returns no URL fails that forge. Not a Reference until it is attached to a Node.
_Avoid_: reference, citation, a summary with no URL

**Fundamentals**:
The published reading for one LLM track / goal, the same text for every learner of that goal, shown in the locale she already chose, with matching English and pt-BR editions. A Node may link to the chapters that teach its skill. Email identity opens every published goal's Fundamentals before a Roadmap exists, and it is not a Node, not a Roadmap, and not a Reference.
_Avoid_: Canonical skill content, skill lesson, course, Node Reference, forge post, a second language switch, a Goal switch

### Identity

**Anonymous session**:
A learner presence without Email identity. It cannot enter the product loop.
_Avoid_: unauthenticated, logged out, guest, “no auth”

**Email identity**:
Proof that the learner owns an email address, established by Career Forge OTP. This is what “authenticate” means in product talk.
_Avoid_: authenticate (overloaded), login (generic), Borderless account, membership, Operator OTP

**Email identity session**:
Email identity held on this browser until Sign out or expiry. It authorizes the product loop. The browser proves it on each product-loop request. Distinct from Operator identity even when the email is the same, and distinct from a Learner agent credential.
_Avoid_: login cookie, localStorage token, Bearer token, Operator session, Coding agent session, a value the page script can read

**Career Forge password**:
A password Career Forge stores. The first access proves the email with OTP and sets this password; later access uses the password. It opens a learner who has no Borderless account, and the same user when that email later signs in with the Borderless password. A forgotten password is replaced through that inbox. Distinct from the Borderless password.
_Avoid_: Borderless password, Operator OTP, Membership, Entitlement

**Sign out** (UI: *Sair*):
Ends the Email identity session on this browser. Clears all client state and revokes that session server-side. Returns the learner to the Identity gate — not “logged out of Borderless.” A Learner agent credential stays until the learner revokes that credential.
_Avoid_: logged out, logout (generic), deauthenticate, Borderless sign-out, revoking a Learner agent credential

**Coding agent** (UI: *Coding agent* / *Agente de código*):
An agent the learner runs on her own machine and connects to Career Forge with a Learner agent credential.
_Avoid_: mentor, tutor, Live Roadmap Forge, mock interview, the agent-engineer goal

**Coding agent connect**:
The visit she allows so one Coding agent can hold a Learner agent credential. It shows her Email identity and what that agent will be able to do. The credential exists once that agent has it, and it is named for that agent. A second allow of the same agent is another credential, told apart by the time. Sign out and a later sign-in continue the visit. Leaving the visit, refusing, opening it on another device, or the visit never reaching the agent grants nothing.
_Avoid_: a fresh email proof, an email code, a password on the Coding agent page, another device, a verified client identity, a name she types, a name the model claims, a pasted prompt, a confirmation Career Forge keeps open after Allow

**Learner agent credential**:
A secret one Coding agent holds after she allows a Coding agent connect, until she revokes that credential in Career Forge. She never sees it. A second allow is another credential. The agent dropping its copy and Sign out both leave it alive. With it the agent lists her Roadmaps, reads the active one, marks Tasks and References on Nodes that are not locked, and receives a skill that teaches the Next Node, or another open Node she chose.
_Avoid_: session, access JWT, Sign out, share link, resume link, the agent-engineer goal, a fresh email proof, showing her the secret, one secret shared across Coding agents

**Identity gate**:
The rule that the product loop requires Email identity before any step in it. Welcome, the Bancada of a visitor, share, and resume stay outside. The account is asked for when she creates a Roadmap, skips the challenge or signs in. Not billing.
_Avoid_: paywall, post-forge upgrade, Welcome login, entry-gate on marketing

**Membership**:
Soft label of the learner as BASE, PSP, or external. Only BASE and PSP are the included programs. A Borderless membership of FREE is external.
_Avoid_: login, account type, FREE as a third included program, “authenticated as BASE”

**Entitlement**:
The right to start diagnosis and to forge. BASE and PSP have it without billing, for up to 2 completed forges in a UTC month. External — no Borderless account, or a Borderless membership of FREE — may start one forge in the life of the account, and only when no forge has been completed on that account. Starting it spends the allowance, including when the forge fails or the learner leaves. A completed forge, including one completed as BASE or PSP, spends it too: becoming FREE after that leads to the subscription. Diagnosis may be repeated until that start. That forge includes the diagnosis that builds it. After that forge, external entitlement comes from a Career Forge subscription. A Borderless-linked learner’s membership is read again on each entitlement check. A failed read keeps the last label that was read successfully. The next entitlement check retries that read in silence once five minutes have passed since the failure. A subscribed external sits outside the monthly ceiling. An existing Roadmap is not withheld for lack of entitlement.
_Avoid_: authentication, pay-before-the-first-forge, a second free forge, ransoming artifacts, treating FREE as an included program

**Paywall**:
The billing gate for an external learner whose lifetime forge is spent and who has no Career Forge subscription. It blocks **starting** diagnosis and **starting** a forge. It does not apply to BASE or PSP. It does not lock Welcome, share, resume, choosing a goal, or a Roadmap they already have. Public Labs price: USD $7/mo, billed in-loop after Email identity — not on `/welcome`. Checkout is Career Forge’s Checkout. Checkout may show that amount in BRL. No second list price.
_Avoid_: OTP, login, calling the identity gate “the paywall”; blocking an existing Roadmap; blocking the goal picker; putting Stripe on Welcome; offering the paywall to BASE or PSP

### Continuity & operations (V3)

**Roadmap presence**:
The learner on an existing Roadmap: opening it, ticking a checklist item, validating, forging, or opening a Reference. A Coding agent marking a Task or Reference done is the learner ticking that item.
_Avoid_: token refresh, Welcome, opening the email, a click that stops at the Identity gate, a Coding agent reading the Roadmap, a Coding agent clearing a tick

**Quiet stretch**:
168 hours in UTC since the learner's last Roadmap presence.
_Avoid_: streak, calendar week, “you’re behind”

**Continuity email**:
An email that brings a learner back to an existing Roadmap after a quiet stretch. It goes only to a learner who turned it on. She may choose the days and the time it can leave, in her time zone. That does not send more of them: one per quiet stretch. The interface calls it a study reminder. When a next Node exists, the email names it. Channel is email first.
_Avoid_: Billing email, notification (generic), nudge spam, push, streak, “you’re behind”, a weekly schedule

**Public link**:
A read-only address to a copy of one Roadmap: its title, its skills, which are approved, and the evidence she ticked. The learner previews the copy, and the link expires.
_Avoid_: resume link, live view, mentor report

**Deletion request**:
The learner's confirmed request to delete the account. It stops public links, resume links, Learner agent credentials, and Continuity emails at once. Erasing the data is a later step.
_Avoid_: deleted account, Sign out

**Billing email**:
An email to a paying external learner that a subscription charge failed, while Entitlement still holds. Its own track, separate from a Continuity email.
_Avoid_: Continuity email, dunning, Paywall, “access ended”, Roadmap, next Node, Welcome checkout

**Failed-charge spell**:
The stretch from a failed subscription charge on a paying external learner until a later charge succeeds.
_Avoid_: quiet stretch, retry, dunning sequence

**System observability**:
Capturing product, API, and UI failures for engineers (Sentry FE+BE). Distinct from LangSmith, which traces LLM GraphRuns only.
_Avoid_: calling LangSmith “observability” alone; learner-facing error desk; Operator error strip (deferred)

### Model supply

**Direct provider**:
OpenAI, reached by Career Forge itself for model chat.
_Avoid_: the OpenAI library, LangChain, “the SDK”

**Model gateway**:
OpenRouter — the single front Career Forge uses for model chat and Forge search while the Provider switch is on. The graph runtime stays.
_Avoid_: Open Route, a second LLM stack, a library swap

**Model chat**:
A structured model call behind the diagnosis interview, forge planning, gap classification, Tutor, Mentor, plan evaluation, mock interview, and the grading of an official assessment.
_Avoid_: Forge web search, embeddings, the rule-based diagnosis graph

**Provider switch**:
The one live control on the Access desk, written by the Access role, that chooses the Run provider for model chat and Forge search. One switch for the whole product. Remembered across restarts. No stored choice means the Direct provider. It can be turned on only when the Model gateway is configured, and turned off only when the Direct provider is configured. A missing key after that does not fall back to the other provider. The last write records which Operator did it and when. Cost burn still groups by the configured model name. Not per learner, not per graph, and not automatic failover.
_Avoid_: feature flag, model router, a deploy-time env change, an Editor-only write, a click history

**Run provider**:
The provider a diagnosis session, a forge, or a single-shot model chat holds for its whole life. A diagnosis session takes it at start, and every turn uses it until the session is complete. A forge takes it when that forge is created; model chat and Forge search in that forge use it. Tutor, Mentor, mock interview and the grading of an official assessment take it when that call is created. The Provider switch does not change a life that has already started.
_Avoid_: per-turn routing inside one diagnosis, per-request routing inside one forge, automatic failover

**Forge search**:
The research inside one Live Roadmap Forge that proposes Forge sources. It uses that forge's Run provider. On the Direct provider it is OpenAI's native web search. On the Model gateway it is the gateway's web search.
_Avoid_: model chat, a Reference, a Video Reference

### Operator console

**Operator**:
A Borderless person who uses the Operator console. Not a learner and not a mentor.
_Avoid_: admin, staff (diagnosis XP persona), editor (that is a role)

**Operator identity**:
Proof the Operator belongs on the Operator console, established by Operator OTP. Distinct from Email identity even when the email is the same — two identities, never one session. Not Membership and not Entitlement.
_Avoid_: login, admin password, “authenticate as staff”, learner OTP plus allowlist

**Operator OTP**:
The Career Forge OTP namespace that proves Operator identity. Separate from the OTP that proves Email identity.
_Avoid_: learner OTP, magic link, shared secret

**Operator console**:
Staff-only surface outside the product loop: Access desk + Content desk, one Operator identity.
_Avoid_: admin panel, dashboard OPS, Staff console

**Access desk**:
The Operator console desk that writes pilot access (Membership stub and billing entitlement) and the Provider switch, shows cost burn read-only, plus Access cards. An Operator who holds both desks may write it. Editor alone may not.
_Avoid_: user admin, impersonation, live kill-switch of Entitlement

**Content desk**:
The Operator console desk for Fundamentals metadata (published, title, URL) in Postgres. Markdown body stays in git. Not a CMS.
_Avoid_: admin editor, NocoDB, Postgres CMS

**Access card**:
Read-only lookup of a learner by email: Email identity, Membership, Entitlement, forge count this month. Not a Roadmap or diagnosis.
_Avoid_: learner file, user admin, mentor view

**Editor**:
The Operator console role that may use the Content desk. An Operator may hold Access, Editor, or both.
_Avoid_: CMS author, admin

### Marketing surface

**Welcome** (`/welcome`):
Commercial Premium B landpage: convert with **Start here** (accessible name: Start diagnosis) into the product loop. BASE/PSP included; unpaid `external` sees USD $7/mo on the landpage, billed in-loop (no Stripe/email on Welcome). Apply / Strategy / Syllabus modals removed (CAR-53). Does not mount the Marketing week map; no `#curriculum` hashes. Logo wall credits Borderless BASE/PSP employers, not Career Forge alumni. Mentors are Yuri Pereira and Pedro Alano. Unsplash testimonials stay until pilot quotes (CAR-93). No Welcome confetti. Does not require Email identity.
_Avoid_: treating Welcome as the identity gate or the Paywall; treating $7 as live checkout on the landpage; putting Stripe on Welcome; the new-Roadmap form as a public screen (only the Bancada at `/` is); selling a static syllabus as the Roadmap

**Marketing week map**:
A static four-phase outline of RAG, Fine-Tuning, Evals, and OpsLLM. Chrome for Welcome only — not a Roadmap and not Live Roadmap Forge. Currently unmounted from Welcome until an explicit product decision brings it back.
_Avoid_: syllabus, AI curriculum, 12-week immersive roadmap, cohort calendar

**Welcome PLG** (`/welcome/plg`):
EN product-led exploration (Granola rhythm). Same CTA → `/`. Direct URL only — do not replace `/welcome`.
_Avoid_: linking PLG from canonical Welcome as a chooser

**Premium A** (`/welcome/premium-a`):
Unlinked bake-off HTML preview (`noindex`). Not the funnel. Legacy `/welcome/premium-b` redirects → `/welcome`.
_Avoid_: resurrecting Premium B HTML as a second public surface
