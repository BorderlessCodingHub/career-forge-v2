# Diagnosis interview — product + engineering spec

> **Authority:** [ADR-001](../decisions/ADR-001-adaptive-diagnosis-ctrr.md) (business decisions) · this doc (operational spec) · [V2-PLAN.md](../V2-PLAN.md) (v2 soft gate / audience)

**Status:** Implemented in production path. **CAR-14 (2026-08-02):** Interviewer/Judge/Finalize prompts + fallback bank + validation templates recalibrated to **English** for BASE/PSP early↔staff across the 4 LLM goals. Live rubric remains the **5 profile dims** (`motivation_goal` … `constraints`). Finalize emits `profile_score = mean(5 confidences)` for CAR-15 soft gate. **CAR-15:** soft gate + lean forge prune + warnings (`soft_gated` / `soft_gate_warning` derived at runtime). **CAR-18:** cutoff `SOFT_GATE_CUTOFF` default **0.50** (midpoint retune from golden seeds); suite in `data/golden_cases/`.

---

## User flow

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend
    participant API as API
    participant CV as cv service
    participant DB as Postgres
    participant GX as GraphExecutor
    participant LLM as LLM

    U->>FE: Screen 1 goal + motivation + XP + CV PDF
    FE->>API: POST /diagnosis/interview/start
    API->>CV: extract_text(pdf) if present
    API->>DB: create session
    API->>GX: diagnosis_interview initialize
    GX->>LLM: Judge seed belief
    GX->>LLM: Interviewer ≤2 questions
    API-->>FE: asking + questions + mapping_progress

    loop until saturated or max rounds (2 personalized, 1 Express)
        U->>FE: answers 1-2 textareas
        FE->>API: POST /diagnosis/interview/{id}/turn
        GX->>LLM: Judge update
        alt complete
            GX->>LLM: finalize DiagnosisResponse
            API-->>FE: complete + diagnosis
            FE->>U: /onboarding/edit
        else
            GX->>LLM: Interviewer next
            API-->>FE: asking + questions
        end
    end
```

## Express or Personalized

She chooses on the goal screen ([ADR-016](../decisions/ADR-016-express-diagnosis.md)). `intake.mode` is `"express"` or `"personalized"`; without it, `personalized`.

| | Express | Personalized |
|---|---|---|
| Hours per week | Required (`422` without them) | Optional |
| Questions | None, or one about her goal, background or practice, when the model finds it missing | Up to two rounds |
| After that | Proposed profile on `/onboarding/edit` | The same |

On `/onboarding/edit` she corrects objective, experience, hours, strengths, gaps and priorities. `POST /diagnosis/confirm` sends them, and the forge reads them. Every turn, streamed or not, carries `round_count`.

---

## API

### `POST /diagnosis/interview/start`

**Body:**

```typescript
{
  user_id: string
  goal_id: string
  motivation: string
  years_xp?: "0-1" | "1-3" | "3-5" | "5+"
  weekly_hours?: number  // 1 to 60; required for express
  mode?: "express" | "personalized"
  cv?: { filename: string; mime_type: "application/pdf"; content_base64: string }
}
```

**Response:**

```typescript
{
  session_id: string
  mode: "express" | "personalized"
  status: "asking" | "complete"   // Express may be complete already
  round_count: number
  questions: InterviewQuestion[]  // 0-2
  mapping_progress: RubricMapItem[]
  diagnosis?: DiagnosisResponse   // when complete
}
```

### `POST /diagnosis/interview/{session_id}/turn`

**Body:**

```typescript
{
  answers: { question_id: string; text: string }[]
}
```

**Response:** same shape; `status: "asking" | "complete"`; `diagnosis` when complete, with `cv_signals` for her to review. A session opens only for its learner (404 otherwise).

---

## Schemas (Pydantic)

| Model | Purpose |
|-------|---------|
| `DiagnosisIntake` | Screen 1 payload |
| `CvAttachment` | The PDF, for the start call only. Neither the file nor its text is stored ([ADR-015](../decisions/ADR-015-learner-data-control.md)) |
| `CvSignals` | LLM-structured extract from CV (optional pass) |
| `RubricDimension` | key, label, confidence, evidence[] |
| `BeliefState` | dict of dimensions |
| `InterviewQuestion` | topic, rubric_key, question, example_of_answer, id |
| `InterviewTurn` | questions + answers append-only |
| `DiagnosisSession` | intake, belief, transcript, status |

Register graph: `diagnosis_interview` in `ai/registry.py`.

---

## Graph nodes (`diagnosis_interview`)

1. `ingest_intake` — normalize intake + cv_text
2. `extract_cv_signals` — optional structured LLM pass on cv_text
3. `initialize_belief` — Judge
4. `plan_questions` — Interviewer (≤2)
5. *(wait — API turn)*
6. `update_belief` — Judge from answers
7. `check_saturation` — threshold or max_rounds
8. `finalize_diagnosis` — belief → `DiagnosisResponse`

Execution: `GraphExecutor.execute(..., stream=False)` per turn.

---

## Prompts (outline)

### Interviewer system

- Audience: BASE/PSP early ↔ staff, **English**, LLM-track goals
- Input: belief snapshot, interviewable, do_not_ask, **goal_brief** (per `goal_id`), transcript
- Rules: max 2 questions; only interviewable keys; no rephrase of closed negatives; `topic` = EN label

### Judge system

- Update confidence + evidence for the **5 live profile dims**
- Output strict JSON matching `BeliefState`

### Finalize

- Map belief → `strengths`, `gaps`, `starting_priorities`, `estimated_mastery`
- Gaps are LLM-track (not git/http/db checklist)
- `profile_score` = mean of 5 dim confidences (CAR-15 soft-gate contract)

---

## Frontend rules

- **No** `DIAG_ROUNDS` for production path
- Render `questions[]` from API; sidebar from `mapping_progress`
- Min answer length per UX (e.g. 8 chars) — client validation only
- Session id in sessionStorage key `career-forge.diagnosis-session-id`

See [`components/diagnosis/AGENTS.md`](../../apps/frontend/src/components/diagnosis/AGENTS.md).

---

## CV ingest

| Step | Owner | LLM? |
|------|-------|------|
| Validate PDF mime/size | `services/cv.py` | No |
| Extract text | pypdf/pdfplumber | No |
| `CvSignals` struct | `services/cv.py` or graph node | Yes (once) |

---

## Testing

- Unit: belief saturation logic, schema validation
- Integration: mock LLM → 3-turn golden path → `DiagnosisResponse`
- Gate B: fill 2 questions → next round → complete → edit screen

---

## Anti-patterns

- ❌ Hardcoded question rounds in `onboarding-data.ts` (prod)
- ❌ Keyword scoring as production diagnosis
- ❌ FE deciding next topic
- ❌ CV required to proceed
- ❌ Streaming per question (use collect per turn)
