# CHECKPOINT — Career Forge product

> **Navigation:** [V2-PLAN](./V2-PLAN.md) · [ROADMAP](./ROADMAP.md) · [STATUS](./STATUS.md) · [claude-design-docs](../claude-design-docs/)

Authoritative product + architecture reference for agents.

---

## One-liner

**Career Forge** — adaptive skill graph that diagnoses, forges the roadmap live, validates mastery, and generates evidence for mentors.

Sub-theme: **Learning with practical validation** (mastery before progression).

**Audience (v2):** BASE and PSP learners only — spectrum from ~6 months XP to decades. Goals repositioned to **LLM engineer** tracks (RAG, Agents, Evals, Fine-tuning).

**AI-first rule:** remove AI → app stops. Identity/diagnosis **must** be LLM-driven ([ADR-001](./decisions/ADR-001-adaptive-diagnosis-ctrr.md)).

**Deploy:** `https://labs.borderlesscoding.com/career-forge` (app under `/career-forge/app`).

---

## Wow features (priority)

| P | Feature | User reaction |
|---|---------|---------------|
| P0 | **Live Roadmap Forge** | "I can see the AI thinking and building MY roadmap" |
| P0 | **Mastery Validation** | "It won't let me pretend I learned" |
| P0 | **Adaptive graph** | "The roadmap changed because I got it wrong" |
| P1 | Study page, Tutor and Mentor | "It knows where I got stuck" |
| P1 | Mock interview | "I can practice without it counting" |

---

## v2 goals (LLM tracks)

| Goal id | Track |
|---------|-------|
| `rag-engineer` | Production RAG & Advanced Retrieval |
| `agent-engineer` | Agent Engineering (MCP, Tool Use, Failure Modes) |
| `llm-evals` | LLM Evaluation & Observability (LLMOps) |
| `fine-tuning` | Fine-Tuning & Alignment (LoRA, DPO, Custom Models) |

Catalog seeds land in F1 (CAR-5). Must-have nodes (job-market lean fit) draft in CAR-8; wired in F2.

---

## Cost & access (v2)

- Hard stop: **R$500/month** global API pool (all billable GraphRuns)
- Gate approval ceiling: **R$700** (Yuri go/no-go)
- Per-user forge cap (1–2/month after gate)
- Soft gate on diagnosis in pilot (lean forge + warning); hard block = later
- First humans: **F3a** after hard caps + landing; product loop requires **Email identity** ([ADR-005](./decisions/ADR-005-identity-gate-product-entry.md) / CAR-57); an unpaid `external` has one forge on the account, then the Paywall (USD $7/mo)
- Public without an account: Welcome, legal pages, the Bancada at `/`, share and resume links
- Demo user `demo-ana`: outside student cost pool

Details: [V2-PLAN.md](./V2-PLAN.md)

---

## Stack (closed)

```
apps/frontend/     Next.js + TS + Tailwind
apps/backend/      FastAPI + Pydantic + SQLAlchemy
PostgreSQL         skill graph state, validations, profiles, graph_runs
LangGraph          diagnosis, diagnosis_interview, roadmap_forge, validation, mock_interview
Agents             tutor (one Node), mentor (one Roadmap)
LangChain          astream_events v2 via GraphExecutor
LangSmith          traces per GraphRun
```

## Application map (implemented)

```mermaid
flowchart TD
  bench[Public_Bancada] --> identity[Email_identity]
  identity --> goal[Goal_and_optional_CV]
  goal --> express[Express_diagnosis]
  goal --> interview[Adaptive_diagnosis_interview_CTRR]
  express --> editDiag[Editable_diagnosis]
  interview --> editDiag
  editDiag --> forge[Live_Roadmap_Forge_SSE]
  forge --> roadmap[Skill_map]
  roadmap --> study[Study_and_Tutor]
  study --> validate[Official_assessment]
  validate --> adapt[Open_eligible_Nodes]
  study --> mock[Mock_interview_practice_only]
  roadmap --> mentor[Mentor]
  validate --> report[Evidence_report]
```

### Frontend routes

| Route | Purpose |
|---|---|
| `(setup)/` | Visitor: the public Bancada. Signed in: Início. `/?new=1`, `/?new=start&goal=` and `/?signin=1`: new Roadmap, its form, sign-in ([ADR-005](./decisions/ADR-005-identity-gate-product-entry.md) §7) |
| `(setup)/onboarding` | Diagnosis: Express or personalized interview (CTRR) |
| `(setup)/onboarding/edit` | Editable diagnosis, with the premises and the résumé data |
| `(setup)/forge` | Live forge timeline SSE |
| `(setup)/forge/complete` | Post-forge transition |
| `(setup)/forges` | Every Roadmap of the learner |
| `(setup)/account`, `/account/preferences`, `/account/subscription` | Account, preferences and reminders, plan and receipts ([ADR-018](./decisions/ADR-018-account-reminders-subscription.md)) |
| `(setup)/privacy` | Reminders, public links, résumé data, conversations, export, deletion ([ADR-015](./decisions/ADR-015-learner-data-control.md)) |
| `(setup)/coding-agent` | Coding agent connections |
| `(artifact)/roadmap` | Skill map with real prerequisites and the Node panel |
| `(artifact)/study` | Study one Node: practice, concepts, references, evidence |
| `(artifact)/fundamentals/[goalId]` | One published reading per goal |
| `(artifact)/reference` | In-product viewer for one Node Reference (`node` + `item`) |
| `(artifact)/validate` | Mock interview, technical interview or practical challenge |
| `(artifact)/report` | Mentor report (Borderless) |

### API surface

Main prefixes. The full list for agents is in [CLAUDE.md](../CLAUDE.md) § API surface.

| Prefix | Key endpoints |
|---|---|
| `/health` | Health probe used by smoke/deploy |
| `/demo/ana` | Demo seed user |
| `/diagnosis` | Legacy single-shot diagnosis |
| `/diagnosis/interview/start`, `/diagnosis/interview/{session_id}/turn` | Multi-turn CTRR diagnosis interview |
| `/forge`, `/forge/{run_id}/stream` | Forge run + SSE timeline |
| `/roadmap/`, `/roadmap/sync` | Steady-state trail + sync |
| `/validation/questions`, `/validation` | Mastery validation |
| `/study/desk`, `/study/position`, `/study/evidence` | Study of one Node, where she stopped, private evidence |
| `/tutor`, `/mentor` | Assistants about one Node and one Roadmap. 409 during an official attempt |
| `/me/profile`, `/me/privacy`, `/me/conversations`, `/me/export`, `/me/shares` | Profile and the learner's control of her data |
| `/billing/summary`, `/billing/portal` | Plan, quota and receipts; Stripe portal for card and cancellation |
| `/mentor-report` | Mentor evidence report |
| `/mock-interview/questions`, `/mock-interview` | Mock interview, practice only |

## Data model summary

Core models under `apps/backend/src/career_forge/db/models/`:

- `user.py`, `profile.py` — user identity, reminder consent and schedule, profile context
- `skill_node.py`, `user_skill_node.py` — static catalog node + node state, kept per Roadmap
- `forge_artifact.py` — one Roadmap of the learner
- `validation.py` — official attempts, with modality and criteria
- `study.py` — study position, evidence, conversations, open official attempts, dismissed suggestions
- `diagnosis_session.py` — multi-turn interview sessions
- `graph_run.py` — GraphExecutor run audit trail (`graph_runs`)

## Deployment baseline

- Primary runbook: [DEPLOY-LABS-MANUAL.md](./DEPLOY-LABS-MANUAL.md) — path `labs.borderlesscoding.com/career-forge`
- Images: GHCR (`ghcr.io/borderlesscodinghub/career-forge-{backend,frontend}`; CI login via PAT `GHCR_TOKEN`)
- Post-deploy: `curl -fsS` health on API path under Labs

## AI execution layer

Unified under `career_forge/ai/`:

- **GraphRun** — one execution record (id, graph_name, user_id, status, I/O, events)
- **AgentFactory** — `factory.get("roadmap_forge")` → configured runnable
- **GraphExecutor** — always `astream_events` v2; `stream=False` collects, `stream=True` → SSE
- **Registry** — `diagnosis`, `diagnosis_interview`, `roadmap_forge`, `validation`, `mock_interview`, `mentor`, `tutor`

Canonical doc: [engineering/EXECUTION-FLOW.md](./engineering/EXECUTION-FLOW.md) · [engineering/AI-EXECUTION.md](./engineering/AI-EXECUTION.md) · [ARCHITECTURE.md](./ARCHITECTURE.md)

---

## Live Roadmap Forge

Post-onboarding LangGraph loop:

1. `load_topics` — roadmap.json catalog
2. `analyze_gaps` — LLM streams reasoning
3. `research_enrich` — OpenAI native `web_search` + official source citations
4. `plan_study_graph` — planner LLM creates a structured `StudyPlan`
5. `evaluate_plan` — mini evaluator returns `ship|revise`; feedback can loop back into planner
6. `accumulate_graph` — converts approved `StudyPlan` into `graph_ready` nodes with tasks/references/prerequisites
7. `emit_final` — SSE `graph_ready`

SSE events: `reasoning_delta`, `artifact_found` (with `sources[]` for web search), `node_updated`, `step_complete`, `graph_ready`

---

## Skill graph model

**Static catalog:** `data/roadmap.json` — nodes, prerequisites, outcomes, rubric

**Dynamic state:** `user_skill_nodes` — status, mastery_score, evidence[], one row per Node and Roadmap

Statuses: `bloqueado | recomendado | em_estudo | validar | aprovado | revisar`

**Mastery rules** ([ADR-013](./decisions/ADR-013-official-assessments-per-roadmap.md)): only the technical interview and the practical challenge count, with a cutoff of 70. A Node opens when its prerequisites are approved. An approval is never withdrawn; a later attempt below 70 marks it for review.

---

## UI reference

Canonical UX: [claude-design-docs/UX-FLOW.md](../claude-design-docs/UX-FLOW.md) · [SCREEN-INTENT.md](../claude-design-docs/SCREEN-INTENT.md)

Claude Design prototype: [claude-design-docs/prototype/](../claude-design-docs/prototype/) — tokens/components; rebrand tokens in F3.

**Visual identity, learner area:** the Studio, from the approved L2 prototype — [ADR-017](./decisions/ADR-017-studio-identity.md) · [design-tokens.md](../claude-design-docs/design-tokens.md).

**Visual identity, Welcome, legal and operator pages:** Borderless Community theming — [BORDERLESS-THEMING.md](../claude-design-docs/BORDERLESS-THEMING.md). Brand kit colors for v2: `#121212` / `#5316CC` / `#2DEBB1` (official logo; `#44D5AD` retired).

---

## Adaptive diagnosis (ADR-001)

The learner chooses **Express** (what she declares, at most one question) or the **personalized interview**: **CTRR** rubric + Interviewer/Judge loop, max 2 questions/turn, accumulative transcript. Both take an optional PDF résumé, read once and not stored, and end in the same `DiagnosisResponse`, which she corrects ([ADR-016](./decisions/ADR-016-express-diagnosis.md)).

v2: recalibrate prompts for BASE/PSP + practical / system-AI questions; **soft gate** below score (lean forge + warning) in the pilot.

Spec: [product/DIAGNOSIS-INTERVIEW.md](./product/DIAGNOSIS-INTERVIEW.md)

---

## Runtime environments

| Environment | Baseline |
|---|---|
| Local dev | `make up` (`docker-compose.yml`) + `.env.example` |
| Verification | `make smoke`, `make agent-verify`, backend `/health` |
| Labs | GHCR + VPS Labs + host nginx path (see DEPLOY-LABS-MANUAL) |

## Documentation quick index

| Need | Read |
|---|---|
| v2 plan / decisions | [V2-PLAN.md](./V2-PLAN.md) |
| Product overview | [CHECKPOINT.md](./CHECKPOINT.md) |
| Current work | [ROADMAP.md](./ROADMAP.md), [STATUS.md](./STATUS.md) |
| AI runtime | [engineering/EXECUTION-FLOW.md](./engineering/EXECUTION-FLOW.md), [engineering/AI-EXECUTION.md](./engineering/AI-EXECUTION.md) |
| Deploy Labs | [DEPLOY-LABS-MANUAL.md](./DEPLOY-LABS-MANUAL.md) |
| Diagnosis | [product/DIAGNOSIS-INTERVIEW.md](./product/DIAGNOSIS-INTERVIEW.md) |
| Learner area: rules and scope | [product/ESTUDIO-BORDERLESS.md](./product/ESTUDIO-BORDERLESS.md), [ADR index](./decisions/README.md) (013 to 018) |

## Demo script (5 min)

1. Bancada → account → goal, objective, experience and hours (+ optional résumé)
2. Express or AI diagnosis interview → editable diagnosis
3. **Editable diagnosis** — adjust gap, click **"Generate roadmap"**
4. **Forge stream** (timeline steps 1–N, no graph) → **animation reveal** → skill map
5. Study a Node with the Tutor
6. Official assessment → score by criterion / the map reacts
7. Mentor and report

---

## Out of scope (v2)

See [V2-PLAN.md](./V2-PLAN.md) — SSO beyond platform, job-RAG forge, Frame landing, hard diagnosis block, OPS dashboards.
