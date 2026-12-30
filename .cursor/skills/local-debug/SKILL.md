---
name: local-debug
description: Use when debugging local failures, failed to fetch, API errors, Docker stack issues. Always apply for bug reports and runtime errors in Career Forge.
---

# Local debug (Career Forge)

Systematic checklist for **local dev** failures: `failed to fetch`, CORS, Docker, API 4xx/5xx, LLM flows.

---

## 1. Stack status

```bash
cd /path/to/career-forge-v2
docker compose ps
make status   # if available
```

| Service  | Host port | Internal | Health |
|----------|-----------|----------|--------|
| frontend | `${WEB_HOST_PORT:-3300}` → 3000 | — | Next dev |
| backend  | 8000 | backend:8000 | `GET /health` |
| postgres | 5432 | postgres:5432 | `pg_isready` |

Start / restart:

```bash
docker compose up -d --build
docker compose restart backend frontend
```

---

## 2. Log inspection

**Docker (primary):**

```bash
docker compose logs backend --tail 100
docker compose logs frontend --tail 50
docker compose logs postgres --tail 30
```

Watch live during repro:

```bash
docker compose logs -f backend
```

**Local log files** (only when `ENV=local` or `DEBUG=true` on backend):

- `logs/backend.log` — structured Python logs from FastAPI startup onward
- Created automatically; directory is gitignored except `.gitkeep`

Frontend: fetch errors log to browser **Console**; improved messages in `api-client.ts` mention CORS and `backendUrl`.

---

## 3. CORS / "failed to fetch"

Browser `TypeError: Failed to fetch` on POST often means **CORS preflight failed** (OPTIONS 400), not a missing route.

**Verify preflight:**

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X OPTIONS \
  "http://localhost:8000/diagnosis/interview/start" \
  -H "Origin: http://localhost:3300" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type"
```

Expect **200**. If **400**, add the browser origin to `CORS_ORIGINS` in `.env`:

```bash
# Must match WEB_HOST_PORT (common: 3300)
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,http://localhost:3300,http://127.0.0.1:3300
```

Restart backend after `.env` change: `docker compose up -d backend`.

**API URL:** frontend uses `NEXT_PUBLIC_BACKEND_URL` / `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`). In Docker, browser calls **host** port 8000, not `backend:8000`.

---

## 4. API smoke (diagnosis interview)

```bash
# Health
curl -s http://localhost:8000/health | jq .

# Start interview (requires OPENAI_API_KEY in .env)
curl -s -X POST http://localhost:8000/diagnosis/interview/start \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "debug-user",
    "goal_id": "backend",
    "motivation": "Quero crescer como backend engineer com foco em APIs.",
    "years_xp": "1-3"
  }' | jq .
```

---

## 5. Environment checklist

| Variable | Purpose |
|----------|---------|
| `WEB_HOST_PORT` | Host port for frontend (3300 common) |
| `CORS_ORIGINS` | Must include `http://localhost:<WEB_HOST_PORT>` |
| `BACKEND_URL` / `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:8000` |
| `OPENAI_API_KEY` | Required for diagnosis interview LLM |
| `DATABASE_URL` | Postgres connection |
| `ENV=local` / `DEBUG=true` | Enables `logs/backend.log` |

Copy template: `.env.example` → `.env`. Never commit `.env`.

---

## 6. LangSmith (LLM traces)

After API reaches backend but LLM misbehaves:

```bash
./scripts/langsmith-env.sh
./scripts/langsmith-env.sh trace list --project "$LANGSMITH_PROJECT" --last-n-minutes 30 --error
```

Full workflow: [langsmith-inspect skill](../langsmith-inspect/SKILL.md).

---

## 7. Backend tests

```bash
make test
# or
docker compose exec backend pytest
```

---

## 8. Common fixes (discovered in repo)

| Symptom | Cause | Fix |
|---------|-------|-----|
| `failed to fetch` on onboarding step 2 | CORS preflight 400 — frontend on :3300, `CORS_ORIGINS` missing that origin | Add `:3300` origins to `.env`, restart backend |
| OPTIONS 400 in backend logs | Same as above | `docker compose logs backend \| grep OPTIONS` |
| Interview 500 | Missing `OPENAI_API_KEY` | Set in `.env`, restart backend |
| Frontend can't reach API | Wrong `NEXT_PUBLIC_BACKEND_URL` | Must be host URL, not Docker service name |
| `make test` fails with `connection refused` on `localhost:5432` | Postgres was not started before pytest | Run `make test` from repo root (boots `postgres`, waits readiness, runs `alembic upgrade head`, then pytest) |
| Forge page `network error`, 0 steps | Diagnosis `track_id` saved as goal slug (`rag-engineer`) but catalog is `rag-engineer-beginner.json`; SSE yields FileNotFoundError then connection abort masks as network error | Fixed via `normalize_catalog_track_id` in `paths.py` + persist/load forge input; click **Tentar novamente** after backend reload |
| `make smoke` hangs / CI fails frontend probe | Wrong probe URL (`:3000` default, or ignored CI `:13000`) | Source `.env`; `WEB_URL` override → else `http://localhost:${WEB_HOST_PORT:-3300}/career-forge`; CI sets `WEB_URL` + `WEB_HOST_PORT=13000` |
| Operator console shows `Failed to fetch` while learner API works | Cookie client used `NEXT_PUBLIC_BACKEND_URL` and crossed origins instead of the path-scoped Labs route | Operator client must call `${NEXT_PUBLIC_BASE_PATH}/operator/*`; Next same-origin rewrite forwards to backend |
| OTP never emails in Docker even with `RESEND_API_KEY` in `.env` | Compose only injects keys listed in `backend.environment`; default `MAILER_BACKEND=log` | Add `MAILER_BACKEND` / `RESEND_API_KEY` / `MAIL_FROM` to compose; recreate backend; confirm `/proc/1/environ` |
| `Cannot reach API …/me/forges: Failed to fetch` while `GET /health` and OPTIONS 200, `CORS_ORIGINS` already has `:3300` | `BearerAuthMiddleware` was outermost; 401 JSONResponse skipped CORS so the browser hid `Invalid or expired Bearer token` | CORS must be added last (outermost). After rebuild: if still 401, wipe `career-forge.access-token` and sign in again (stale JWT / `JWT_SECRET` change) |
| `make up` — backend unhealthy, `BORDERLESS_TOKEN_ENCRYPTION_KEY is required` | `IDENTITY_METHOD=borderless_password` and the key is empty (CAR-128). Compose does not invent one | Generate a Fernet key into `.env`, then `docker compose up -d --force-recreate backend` |
| `GET /fundamentals/{goal}/guide` 404 from `localhost:8000` while the frontend already calls `/guide` | Frontend source is bind-mounted, so the client updates immediately. Backend `src` is copied into the image and is not mounted | `docker compose up -d --build backend`. OpenAPI must list `/fundamentals/{goal_id}/guide`. A 401 without a bearer token is the auth middleware, not a missing route |
| Identity gate shows `API request failed: not allowed` on `localhost:3300/career-forge` | `IDENTITY_METHOD=pilot_enter` and `POST /auth/pilot/enter` returned 403 `not_allowed` because the address is missing from `billing_pilot_emails`. `OPERATOR_ALLOWLIST` does not grant learner entry | Add the learner email on the Operator Access desk (`/career-forge/operator`), then Continue again. Password/OAuth sign-in needs `IDENTITY_METHOD=borderless_password` and a backend recreate |
| `make up` — backend unhealthy, frontend not started | Uvicorn dies in `init_sentry`: sentry-sdk 3 rejects `before_send_transaction` (`Unknown option`). Healthcheck then gets connection refused on `:8000` | Drop `before_send_transaction`; keep `before_send` and `before_send_span`. Rebuild backend (`src` is copied into the image) |

**When you find a new local-only trick, append it to section 8 of this skill.**
