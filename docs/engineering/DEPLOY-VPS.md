# Deploy Career Forge on a VPS (nginx + Docker Compose + Let's Encrypt)

> **Labs path is primary for v2.** Prefer [DEPLOY-LABS-MANUAL.md](../DEPLOY-LABS-MANUAL.md)
> (`labs.borderlesscoding.com/career-forge`). This document remains for alternate
> subdomain / dual-domain nginx setups.

This is a deployment runbook for a VPS where **host nginx** already exists. Docker only runs the apps and Postgres; nginx + Certbot live on the host.

Product-level deployment overview lives in [docs/CHECKPOINT.md](../CHECKPOINT.md) under **Deployment baseline**.

## Assumptions

1. You have an existing `nginx` installation on the VPS **or** you expose the frontend via Cloudflare Tunnel to a path gateway (e.g. `labs.borderlesscoding.com/career-forge`).
2. For the classic nginx+subdomain setup, you have DNS `A` records pointing to this VPS for:
   - `APP_DOMAIN` (frontend)
   - `API_DOMAIN` (backend + SSE)
3. You can SSH into the VPS.

The Next app uses `basePath: /career-forge`. Under labs path routing (gateway + Tunnel), leave `NEXT_PUBLIC_BACKEND_URL` / `NEXT_PUBLIC_API_URL` empty so the browser calls same-origin `/career-forge/…` API prefixes; compose sets `API_INTERNAL_URL=http://backend:8000` for Next rewrites (SSE without browser CORS to `:18000`). Set `CORS_ORIGINS` to include `https://labs.borderlesscoding.com` and/or `https://labs-gateway.yuri-491.workers.dev` on the backend.

## Labs path checklist (gateway + Tunnel)

1. Deploy frontend+backend on VPS (`docker-compose.prod.yml`); frontend listens on `FRONTEND_HOST_PORT` (default `13000`).
2. Cloudflare Tunnel → `http://127.0.0.1:13000` (public origin **without** `/career-forge` path — Next serves under basePath).
3. Set labs-gateway `CAREER_FORGE_ORIGIN` to that tunnel HTTPS origin.
4. Backend `CORS_ORIGINS=https://labs.borderlesscoding.com,https://labs-gateway.yuri-491.workers.dev` (Origin has no path).
5. Leave `NEXT_PUBLIC_BACKEND_URL` / `NEXT_PUBLIC_API_URL` empty in the frontend image build so API calls stay same-origin under `/career-forge`.
6. Smoke: `curl -i https://labs-gateway…/career-forge` and `…/career-forge/health`.

For host-nginx path blocks (`/career-forge` + `/career-forge/api`), see [DEPLOY-LABS-MANUAL.md](../DEPLOY-LABS-MANUAL.md).

## Files in this repo

- Production compose: [`docker-compose.prod.yml`](../../docker-compose.prod.yml)
- VPS env template: [`/.env.production.example`](../../.env.production.example)
- Nginx templates + generator:
  - [`deploy/nginx/*.conf.template`](../../deploy/nginx/)
  - [`deploy/scripts/render-nginx.sh`](../../deploy/scripts/render-nginx.sh)
- CI/CD: [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml)

## GitHub Actions setup (one-time)

GHCR image names must be **lowercase**. This project publishes under `ghcr.io/borderlesscodinghub/...` (derived from `GITHUB_REPOSITORY_OWNER` in CI). Login uses a personal PAT (`pedroalano` + `GHCR_TOKEN`) — not `GITHUB_TOKEN` — so org Actions workflow-permission settings are not required.

### Personal access token (PAT)

1. GitHub profile → **Settings → Developer settings → Personal access tokens**
2. Create a token with **`read:packages`** and **`write:packages`**
3. The account must be able to **publish packages under the org** `BorderlessCodingHub` (membership with package write). If the first push returns 403, ask an org admin to grant package write / create `career-forge-*` packages.
4. Store the value as repo secret **`GHCR_TOKEN`**

### Repository secrets

**Settings → Secrets and variables → Actions → Secrets**

| Secret | Value |
|--------|--------|
| `GHCR_TOKEN` | PAT from above |
| `GHCR_USERNAME` | `pedroalano` (optional; workflow uses `pedroalano` explicitly) |
| `VPS_HOST` | VPS IP or hostname |
| `VPS_USER` | SSH user (e.g. `ubuntu`) |
| `VPS_SSH_KEY` | Private SSH key (PEM) for the VPS |

### Repository variables

**Settings → Secrets and variables → Actions → Variables**

| Variable | Example |
|----------|---------|
| `NEXT_PUBLIC_BACKEND_URL` | _(empty for labs same-origin)_ or `https://api.yourdomain.com` |
| `NEXT_PUBLIC_API_URL` | _(empty for labs same-origin)_ or `https://api.yourdomain.com` |

These are baked into the frontend image at **build** time in CI. For labs path + Tunnel/gateway, prefer empty so the client uses `/career-forge/…` with Next rewrites.

### Package visibility

After the first successful workflow run, open [github.com/orgs/BorderlessCodingHub/packages](https://github.com/orgs/BorderlessCodingHub/packages) (or the package pages created under the org) and set `career-forge-backend` / `career-forge-frontend` to **public**, or keep private and ensure the VPS `docker login` token can **read** packages. Link each package to the `career-forge-v2` repo when the UI allows.

## 1) Prepare the VPS directory

Example path used by the deploy workflow:

```bash
# clone or sync repo
cd /home/ubuntu/soft-push
```

If you use a different path, update `APP_DIR` in [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml).

## 2) Create `/home/ubuntu/soft-push/.env`

```bash
cd /home/ubuntu/soft-push
cp .env.production.example .env
nano .env
```

Set at minimum:

- `POSTGRES_PASSWORD` (strong, non-empty)
- `APP_DOMAIN` and `API_DOMAIN`
- `CERTBOT_EMAIL`
- `OPENAI_API_KEY` and `LANGSMITH_API_KEY`
- `CORS_ORIGINS` must include the browser origin (`https://$APP_DOMAIN`, or `https://labs.borderlesscoding.com` when the app is served under `/career-forge` — Origin has no path)
- `FRONTEND_HOST_PORT` and `BACKEND_HOST_PORT` must be free on the host (defaults `13000` / `18000`)
- `GHCR_IMAGE_NAMESPACE=ghcr.io/borderlesscodinghub`
- `IMAGE_TAG=latest` (must match tags pushed by CI)

Tip: compose binds app ports to `127.0.0.1` only; nginx is the public entrypoint. **Do not** use `docker-compose.yml` (dev) on the VPS — it can publish Postgres on `5432` and conflict with other stacks.

### Skill catalog data (`data/roadmap.json`)

Production compose mounts the repo `data/` directory read-only into the backend container as `/data` (see [`docker-compose.prod.yml`](../../docker-compose.prod.yml)). The backend uses `ROADMAP_JSON_PATH=/data/roadmap.json` (default in compose).

**Required on the VPS:** keep `data/roadmap.json` in the deploy directory (same tree as `git pull` / CI sync). Without it, backend startup seed fails and forge/roadmap flows have no `skill_nodes`.

On every backend container start, the prod entrypoint runs `python -m scripts.seed` after migrations. That upserts the skill catalog idempotently. `SEED_DEMO_ANA=true` (optional) runs a second seed pass with `--demo-ana` for the pitch demo user only; production should leave `SEED_DEMO_ANA=false` (see [`.env.production.example`](../../.env.production.example)).

**Persistence stores:** set `DIAGNOSIS_SESSION_STORE=postgres` and `GRAPH_RUN_STORE=postgres` (defaults in compose when `ENV=production`) so interview sessions and forge `GraphRun` records survive container restarts.

## 3) Generate nginx server blocks

`render-nginx.sh` uses **restricted** `envsubst` so nginx variables like `$host` are not stripped.

```bash
cd /home/ubuntu/soft-push
ENV_FILE=./.env ./deploy/scripts/render-nginx.sh
```

If `envsubst` is missing:

```bash
sudo apt-get update
sudo apt-get install -y gettext-base
```

Install generated configs:

```bash
sudo cp deploy/nginx/generated/*.conf /etc/nginx/sites-available/
sudo ln -sf /etc/nginx/sites-available/career-forge-*.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 4) Get TLS certificates with Certbot

```bash
set -a && source .env && set +a
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx \
  -d "$APP_DOMAIN" \
  -d "$API_DOMAIN" \
  --email "$CERTBOT_EMAIL" \
  --agree-tos
sudo certbot renew --dry-run
```

## 5) Start the production stack

### Option A: Pull from GHCR (recommended)

```bash
cd /home/ubuntu/soft-push
set -a && source .env && set +a

echo "$GHCR_TOKEN" | docker login ghcr.io -u pedroalano --password-stdin
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d --no-build
```

Or trigger **Actions → Deploy production (VPS)** on `main` (requires `VPS_*` secrets). The deploy job **git-pulls `origin/main` (ff-only)** in `APP_DIR` so `docker-compose.prod.yml` env wiring matches git, then pulls GHCR images and `up -d`. A dirty VPS working tree fails the deploy on purpose. Health check: `http://127.0.0.1:18000/health`.

Always **`pull`** before **`up`** when using `IMAGE_TAG=latest`.

### Option B: Build on the VPS (no GHCR)

```bash
cd /home/ubuntu/soft-push
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
```

## 6) Smoke tests

```bash
curl -fsS "http://127.0.0.1:${BACKEND_HOST_PORT}/health"
curl -fsS "https://$API_DOMAIN/health"
```

Forge SSE (through nginx):

```bash
curl -N -H "Accept: text/event-stream" "https://$API_DOMAIN/forge/<run_id>/stream"
```

### Study reminders

Nothing in the stack sends reminders by itself. Without the job below, **no reminder leaves**, even for a learner who asked for them. Add it to the crontab of the user that runs the stack, with the path of this deploy:

```cron
5 * * * * cd /home/ubuntu/career-forge && docker compose -f docker-compose.prod.yml exec -T backend python -m scripts.continuity_sweep >> continuity.log 2>&1
```

Keep it hourly: a learner can choose the days and the time, and a daily run misses most of them. It prints how many e-mails were accepted. It needs `MAILER_BACKEND=smtp` and `FRONTEND_URL`.

### Stripe portal

The Subscription screen sends card changes and cancellation to the Stripe customer portal. Enable both in the portal settings, or the cancel button opens the portal without that option.

## 7) Rollback

**Account deletions stop the rollback.** After the first processed deletion, `alembic downgrade` refuses to go below 046, so the steps below no longer apply. Do not start an image from before 046 either: it treats a closed account as an open one. Correct the problem in a new release.

Migration `049_cv_removed` adds one column to `diagnosis_sessions`, false by default. An older image runs on this schema and ignores it.

Migration `048_generated_skill_owner` empties the text of generated skills in the shared `skill_nodes` table, after each Roadmap has its own copy ([ADR-019](../decisions/ADR-019-generated-skill-belongs-to-the-roadmap.md)). **The cleanup cannot be undone.** `alembic downgrade 047_reminder_schedule` does not bring the text back. An older image runs on this schema, but its forges write private text to the shared rows again. After going back to this version, run in `apps/backend`: `alembic downgrade 047_reminder_schedule`, then `alembic upgrade head`.

Migration `047_reminder_schedule` adds the days, time and time zone of a reminder to `users`, all optional. Before rolling back past it, run `alembic downgrade 046_deletion_receipt` with the current image. The chosen days are lost. An older image runs on this schema and ignores them.

Migration `046_deletion_receipt` keeps the receipt of each processed deletion. Nothing is processed on a schedule. To process a request, run these in `apps/backend`:

1. `python -m scripts.complete_deletion --list` shows the requests that wait.
2. Review retention and external obligations ([ADR-015](../decisions/ADR-015-learner-data-control.md) lists what can remain).
3. Stop the backend and background writers.
4. Run the command again with the `--user-id` and `--requested-at` of the request, and `--commit-reviewed-request`. **It cannot be undone.**

Migration `045_discard_private_text` moves old Tutor and Mentor messages to the private history of their owner, with their Node, and then removes the technical copies and the résumé files. **The cleanup cannot be undone.** An image from before 045 runs on this schema, but it stores private text again, and a new upgrade does not repeat the cleanup. Old backups can still contain private text.

045 stops, and the backend does not start, if an old dialogue has no known owner or format. Count them before the deploy:

```sql
SELECT r.id FROM graph_runs r LEFT JOIN users u ON u.external_id = r.user_id
WHERE r.graph_name IN ('mentor', 'tutor')
  AND ((r.input - 'user_id' - 'help' - '_trace') <> '{}'
       OR (r.output IS NOT NULL AND r.output <> 'null'::jsonb)
       OR r.raw_events <> '[]' OR r.normalized_events <> '[]')
  AND (u.id IS NULL OR r.input ->> 'message' IS NULL
       OR (r.output IS NOT NULL AND r.output <> 'null'::jsonb
           AND COALESCE(r.output #>> '{output,reply}', r.output ->> 'reply') IS NULL));
```

Reconcile the rows it returns. Do not guess an owner.

Migration `044_study_assistance` adds study positions, evidence, conversations and open attempts. Before rolling back past it, run `alembic downgrade 043_roadmap_history` with the current image. The tables are parked as `*_parked_044`, and the next upgrade puts them back. An older image does not pause the assistants during an official attempt.

Migration `043_roadmap_history` keeps progress per Roadmap. Recreate the backend right after it runs. Before rolling back past it, stop the backend and run `alembic downgrade 042_privacy_controls` with the current image. An older image expects one state row per Node. A copy of every row is parked in `*_parked_043` tables. The next upgrade puts it back and adds approvals and progress made on the older image. An approval on either side stays.

Before rolling back past migration `042_privacy_controls`, run `alembic downgrade 041_pending_email_adopt` with the current image. It revokes every public link. An older image ignores expiry, so without this step expired links open again. An older image also ignores reminder consent and deletion requests, so keep continuity emails off while it runs.

If CI also pushed `:${{ github.sha }}`, pin VPS `.env`:

```env
IMAGE_TAG=<previous-commit-sha>
```

Then:

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d --no-build
```

Build-based rollback on VPS:

```bash
git checkout <previous-commit>
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
```

## Troubleshooting

| Symptom | Cause | Fix |
|---------|--------|-----|
| `repository name must be lowercase` | GHCR tag used mixed-case org name | Use lowercase `ghcr.io/borderlesscodinghub/...` (workflow lowercases `GITHUB_REPOSITORY_OWNER`) |
| Push 403 to org GHCR | PAT lacks org package write | Ask org admin for package write; keep using `GHCR_TOKEN` (not Actions settings) |
| `manifest unknown` on pull | `IMAGE_TAG` mismatch | Set `IMAGE_TAG=latest` or the SHA CI pushed; run `docker compose pull` |
| Postgres exits immediately | Empty `POSTGRES_PASSWORD` in `.env` | Set password; if volume was initialized with another password, `docker compose down -v` (data loss) |
| `Bind for 0.0.0.0:5432 failed` | Wrong compose file (dev) | Use `docker-compose.prod.yml` only |
| `invalid number of arguments in proxy_set_header` | Bare `envsubst` wiped `$host` | Use updated `render-nginx.sh` (restricted substitution) |
| `python: command not found` in deploy job | SSH health check used Python | Fixed in workflow: uses `curl -fsS https://$API_DOMAIN/health` |
| `failed to fetch` in browser | CORS | `CORS_ORIGINS` must match browser Origin (`https://$APP_DOMAIN` or `https://labs.borderlesscoding.com`); restart backend |
| Onboarding SSE 404 on `/diagnosis/interview/.../stream` | Missing rewrite / wrong path | Same-origin client calls `/career-forge/diagnosis/...` (basePath). Ensure `API_INTERNAL_URL` is set on the frontend container and image includes current `next.config.mjs`. Optional: set GitHub vars `NEXT_PUBLIC_BACKEND_URL=https://$API_DOMAIN` for separate API origin |
| Forge/roadmap empty or 500 after deploy | Missing catalog seed / `roadmap.json` | Ensure `data/roadmap.json` exists on VPS; check backend logs for seed errors; restart backend after fixing mount |

## Deploy badge (frontend footer)

After each production frontend image build, CI bakes:

- `NEXT_PUBLIC_BUILD_SHA` — git commit (`github.sha`)
- `NEXT_PUBLIC_BUILD_TIME` — commit timestamp

The app shows a fixed bottom strip on every page: **deploy {shortSha} · {time}** plus a live **API health** dot (`GET /health`).

| Environment | What you should see |
|-------------|---------------------|
| **Production** (post-deploy) | Short SHA matching latest `main` commit; green dot when API is healthy |
| **Local** (`make up`) | `local dev` label when build vars are unset |

To verify a deploy landed: open `https://$APP_DOMAIN`, compare footer SHA with `git log -1 --oneline` on the VPS after `git pull`, and confirm the health dot is green.

## Notes

- Ensure `CORS_ORIGINS` includes `https://$APP_DOMAIN` (or `https://labs.borderlesscoding.com` for the labs path gateway).
- Frontend uses Next `basePath: /career-forge`. Same-origin API calls go to `/career-forge/diagnosis/…`, `/career-forge/forge/…`, etc.; Next rewrites them to `API_INTERNAL_URL` (compose sets `http://backend:8000`). Leave `NEXT_PUBLIC_BACKEND_URL` / `NEXT_PUBLIC_API_URL` empty for that mode so SSE stays same-origin.
- nginx SSE block disables buffering for `/forge/…` (subdomain nginx templates). Under labs+Tunnel, the gateway hits the Next port directly — rewrites handle SSE.
- Optional cross-origin API: CI build args `NEXT_PUBLIC_*` pointing at a public API origin (or nginx `/career-forge/api`).
