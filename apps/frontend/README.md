# Career Forge Frontend

Domain-oriented Next.js 14 App Router under `src/`.

## Layers

| Layer | Path | Responsibility |
|-------|------|----------------|
| **app** | `src/app/` | Routes — `(setup)` entry, onboarding, forge, account and privacy; `(artifact)` roadmap, study, validate, report |
| **components/ui** | primitives | Button, Card, Pill, Drawer |
| **components/layout** | shells | DeployBadge |
| **components/studio** | learner area | StudioArea, StudioTopbar, PageHeading, SplitPage, Sheet, Meter, OptionGroup, StudioArt ([ADR-017](../../docs/decisions/ADR-017-studio-identity.md)) |
| **components/bench** | illustrative Bancada | Bench, MiniBench |
| **components/recovery, home** | entry at `/` | HomeEntry, LandingRecoveryGate, FirstTrail, StudioHome |
| **components/account, privacy** | learner's account and data | AccountPage, PreferencesPage, SubscriptionPage, PrivacyPage |
| **components/study, assistant, validation** | study and assessments | EvidencePanel, AssistantDrawer, AssessmentChooser, InterviewLoop |
| **components/roadmap** | artifact UI | SkillMap, SkillNode, NodeDrawer |
| **components/forge** | streaming UI | ForgeStages, ForgeTimeline, ForgeStep |
| **components/diagnosis** | onboarding | GoalPicker, DiagnosticPills, EditableDiagnosis |
| **lib** | API + SSE | `api-client.ts`, `sse/`, `entry.ts` |
| **types** | contracts | Mirror of backend HAC-7 schemas |

## Run locally

```bash
cd apps/frontend
pnpm install
pnpm dev
```

Vercel project root: `apps/frontend` (see repo `vercel.json`).

Design tokens: the learner area redefines them in `studio.css`, under `data-area="studio"`. Elsewhere, the Borderless palette in `tailwind.config.ts` + `globals.css` (from `claude-design-docs/design-tokens.md`).
