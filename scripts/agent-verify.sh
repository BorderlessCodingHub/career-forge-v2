#!/usr/bin/env bash
# Gate C — harness + backend/frontend structure checks (HAC-31+)
set -euo pipefail

checks=0
passed=0

check() {
  checks=$((checks + 1))
  if "$@"; then
    passed=$((passed + 1))
    echo "  OK: $*"
  else
    echo "  FAIL: $*"
    exit 1
  fi
}

# Succeeds when regex is absent from file (check cannot take a leading `!`).
file_lacks() {
  ! grep -qE "$1" "$2"
}

echo "agent-verify: Career Forge harness"

check test -f AGENTS.md
check test -f docs/CHECKPOINT.md
check test -f docs/AGENT-DELIVERY.md
check test -f docs/engineering/REPO-STRUCTURE.md
check test -f .cursor/rules/end-task-workflow.mdc
check test -f claude-design-docs/README.md
check test -f claude-design-docs/PRODUCT-SOURCE-OF-TRUTH.md
check test -f claude-design-docs/BORDERLESS-THEMING.md
check test -f .cursor/rules/ui-product-sync.mdc
check test -f apps/backend/src/career_forge/ai/executor.py
check test -f apps/backend/src/career_forge/ai/factory.py
check test -f apps/backend/src/career_forge/ai/run.py
check test -f apps/backend/src/career_forge/ai/tools/openai_web_search.py
check test -f apps/backend/src/career_forge/ai/tools/study_plan_planner.py
check test -f apps/backend/src/career_forge/ai/tools/study_plan_evaluator.py
check test -f .cursor/rules/ai-execution.mdc
check test -f docs/engineering/EXECUTION-FLOW.md
check test -f docs/engineering/AI-EXECUTION.md
check test -f docs/decisions/ADR-001-adaptive-diagnosis-ctrr.md
check test -f docs/product/DIAGNOSIS-INTERVIEW.md
check test -f .cursor/rules/diagnosis-interview.mdc
check test -f .cursor/rules/cv-ingest.mdc
check test -f apps/frontend/src/components/diagnosis/AGENTS.md
check test -f apps/backend/src/career_forge/ai/graphs/diagnosis_interview.py
check test -f apps/backend/src/career_forge/api/diagnosis_interview.py
check test -f apps/backend/src/career_forge/services/diagnosis_session.py
check test -f apps/backend/src/career_forge/api/mentor.py
check test -f apps/backend/src/career_forge/ai/agents/mentor.py
check test -f apps/backend/src/career_forge/services/profile_diagnosis.py
check test -f apps/backend/src/career_forge/schemas/profile_diagnosis.py
check test -f apps/backend/src/career_forge/db/stores/postgres_graph_run.py
check test -f apps/backend/src/career_forge/persistence/store_mode.py
check test -f apps/backend/src/career_forge/auth/stream_tickets.py
check test -f apps/backend/src/career_forge/auth/token_revocation.py
check test -f apps/backend/src/career_forge/auth/operator_session.py
check test -f apps/backend/src/career_forge/api/operator.py
check test -f apps/backend/src/career_forge/services/operator_otp.py
check test -f apps/backend/src/career_forge/db/models/operator.py
check test -f apps/backend/src/career_forge/services/operator_access.py
check test -f apps/backend/src/career_forge/services/access_audit.py
check test -f apps/backend/src/career_forge/db/models/operator_access_audit.py
check test -f apps/backend/alembic/versions/016_operator_access.py
check grep -q '"/access/cost-pool"' apps/backend/src/career_forge/api/operator.py
check test -f apps/backend/src/career_forge/db/models/billing_pilot_email.py
check test -f apps/backend/alembic/versions/018_billing_pilot_emails.py
check grep -q '"/access/pilot-emails"' apps/backend/src/career_forge/api/operator.py
check test -f apps/backend/src/career_forge/db/models/provider_switch.py
check test -f apps/backend/src/career_forge/services/provider_switch.py
check test -f apps/backend/alembic/versions/028_provider_switch.py
check grep -q '"/access/provider-switch"' apps/backend/src/career_forge/api/operator.py
check grep -q 'OPENROUTER_API_KEY' .env.example
check file_lacks 'ENTITLEMENT_BILLING_ALLOWLIST|entitlement_billing_allowlist' apps/backend/src/career_forge/services/entitlement.py
check test -f apps/backend/src/career_forge/services/operator_content.py
check test -f apps/backend/src/career_forge/db/models/skill_content.py
check test -f apps/backend/alembic/versions/017_skill_content.py
check grep -q '"/content/skills"' apps/backend/src/career_forge/api/operator.py
check test -f apps/backend/src/career_forge/services/canonical_content.py
check test -f apps/backend/src/career_forge/api/learn.py
check test -f apps/frontend/src/app/\(artifact\)/learn/\[skillId\]/page.tsx
check grep -q '"/{skill_id}/content"' apps/backend/src/career_forge/api/learn.py
check file_lacks 'open-canonical-learn|canonical-skill-content' apps/frontend/src/components/roadmap/NodeDrawer.tsx
check grep -q '/learn/:skillId/content' apps/frontend/next.config.mjs
check test -d data/canonical
check test -f apps/backend/src/career_forge/services/embed_allowlist.py
check test -f apps/backend/src/career_forge/db/models/embed_allowlist.py
check test -f apps/backend/alembic/versions/019_embed_allowlist.py
check grep -q '"/content/embed-hosts"' apps/backend/src/career_forge/api/operator.py
check grep -q '"/embed-hosts"' apps/backend/src/career_forge/api/reference.py
check grep -q 'list_pending_embed_hosts' apps/backend/src/career_forge/api/operator.py
check test -f apps/frontend/src/components/operator/EmbedHostQueue.tsx
check grep -q 'getReferenceEmbedHosts' apps/frontend/src/app/\(artifact\)/reference/ReferenceViewerContent.tsx
check grep -q 'source: "/reference/embed-hosts"' apps/frontend/next.config.mjs
check grep -q '_covers_self_origin' apps/backend/src/career_forge/services/embed_allowlist.py
check grep -q 'allow-same-origin' apps/frontend/src/lib/reference-viewer.ts
check grep -q 'operator_membership_label' apps/backend/src/career_forge/db/models/user.py
check grep -q 'stripe_subscription_status' apps/backend/src/career_forge/db/models/user.py
check test -f apps/frontend/src/app/operator/page.tsx
check test -f apps/frontend/src/components/operator/OperatorConsole.tsx
check test -f apps/frontend/src/components/operator/AccessDesk.tsx
check test -f apps/frontend/src/components/operator/ContentDesk.tsx
check grep -q 'operator-access-card' apps/frontend/src/components/operator/AccessDesk.tsx
check grep -q 'operator-content-list' apps/frontend/src/components/operator/ContentDesk.tsx
check grep -q '"operator"' apps/frontend/api-proxy-rewrites.mjs
check grep -q 'OPERATOR_ALLOWLIST' docker-compose.yml
check grep -q 'OPERATOR_ALLOWLIST' docker-compose.prod.yml
check grep -q 'RESEND_API_KEY' docker-compose.yml
check grep -q 'RESEND_API_KEY' docker-compose.prod.yml
check grep -q 'SMTP_PASSWORD' docker-compose.yml
check grep -q 'SMTP_PASSWORD' docker-compose.prod.yml
check grep -q 'MAILER_BACKEND' docker-compose.prod.yml
check grep -q 'JWT_SECRET' docker-compose.yml
check grep -q 'JWT_SECRET' docker-compose.prod.yml
check grep -q 'git pull --ff-only origin main' .github/workflows/deploy.yml
check test -f docs/decisions/ADR-006-sign-out-jti-revocation.md
check test -f apps/backend/src/career_forge/services/membership.py
check test -f apps/backend/src/career_forge/services/borderless_signin.py
check grep -q '"/signin"' apps/backend/src/career_forge/api/auth.py
check grep -q '"/auth/signin"' apps/backend/src/career_forge/auth/middleware.py
check grep -q 'raise_if_learner_otp_gone' apps/backend/src/career_forge/services/otp.py
check grep -q 'raise_if_learner_otp_gone' apps/backend/src/career_forge/services/pilot_enter.py
check file_lacks 'signInWithPassword' apps/frontend/src/lib/api-client.ts
check grep -q 'completeBorderlessOAuth' apps/frontend/src/lib/api-client.ts
check grep -q '/auth/borderless/exchange' apps/frontend/src/lib/api-client.ts
check test -f apps/backend/src/career_forge/services/borderless_oauth.py
check test -f apps/backend/alembic/versions/033_borderless_refresh_token.py
check grep -q 'borderless_refresh_token' apps/backend/src/career_forge/db/models/user.py
check grep -q '"/borderless/start"' apps/backend/src/career_forge/api/auth.py
check grep -q '"/auth/borderless/exchange"' apps/backend/src/career_forge/auth/middleware.py
check grep -q 'BORDERLESS_OAUTH_CLIENT_ID' .env.example
check grep -q 'identity-gate-password' apps/frontend/src/components/auth/PasswordIdentityGate.tsx
check grep -q 'IdentityGateShell' apps/frontend/src/components/auth/IdentityGateShell.tsx
check grep -q 'hero-dots' apps/frontend/src/app/globals.css
check grep -q 'IDENTITY_METHOD=borderless_password' docs/DEPLOY-LABS-MANUAL.md
check grep -q 'Do not set BORDERLESS_ACCOUNT_URL' docs/DEPLOY-LABS-MANUAL.md
check grep -q 'BORDERLESS_SIGNIN_URL' .env.example
check grep -q 'BORDERLESS_SIGNUP_URL' .env.example
check test -f apps/backend/src/career_forge/services/entitlement.py
check test -f apps/backend/src/career_forge/services/stripe_billing.py
check test -f apps/backend/src/career_forge/api/billing.py
check test -f docs/engineering/MEMBERSHIP.md
check test -f docs/engineering/ENTITLEMENT.md
check test -f apps/backend/src/career_forge/api/forge.py
check grep -q 'stream-ticket' apps/backend/src/career_forge/api/forge.py
check test ! -f apps/backend/src/career_forge/database.py
check test -f data/must-haves/rag-engineer.json
check test -f data/golden_cases/rag-engineer__mid.json
check test -f docs/product/golden-cases/RUBRIC.md
check test -f docs/product/golden-cases/PEDRO-RUNBOOK.md
check test -f apps/frontend/src/app/layout.tsx
check test -f apps/frontend/src/app/\(setup\)/page.tsx
check test -f apps/frontend/src/app/\(setup\)/welcome/page.tsx
check test -f apps/frontend/src/app/\(setup\)/welcome/plg/page.tsx
check test -f apps/frontend/public/premium-landings/a.html
check test ! -f apps/frontend/public/premium-landings/b.html
check grep -q 'noindex,nofollow' apps/frontend/public/premium-landings/a.html
check grep -q 'preview</title>' apps/frontend/public/premium-landings/a.html
check grep -q '/welcome/premium-a' apps/frontend/next.config.mjs
check grep -q 'destination: "/welcome"' apps/frontend/next.config.mjs
check grep -q '/welcome/premium-b' apps/frontend/next.config.mjs
check test -f claude-design-docs/premium-landings/a/package.json
check test -f claude-design-docs/premium-landings/b/package.json
check test -f apps/frontend/src/components/marketing/welcome/WelcomeShell.tsx
check file_lacks 'premium-a|premium-b' apps/frontend/src/components/marketing/PlgLanding.tsx
check grep -q 'welcome-cta-start' apps/frontend/src/components/marketing/welcome/Hero.tsx
check grep -q 'welcome-cta-start' apps/frontend/src/components/marketing/welcome/Navbar.tsx
check grep -q 'welcome-cta-start' apps/frontend/src/components/marketing/welcome/CtaSection.tsx
check test -f apps/frontend/public/brand/borderless-logo.svg
check test -f apps/frontend/public/brand/favicon.ico
check test -f apps/frontend/src/components/ui/BrandMark.tsx
check test -f apps/frontend/src/lib/brand-assets.ts
check grep -q 'COPY --from=builder /app/public ./public' apps/frontend/Dockerfile
check grep -q '#5316cc\|#5316CC' apps/frontend/src/app/globals.css
check grep -q '#2debb1\|#2DEBB1' apps/frontend/src/app/globals.css
check test -f docker-compose.yml
check test -f apps/backend/src/career_forge/services/billing_email.py
check test -f apps/backend/alembic/versions/022_billing_email_spell.py
check grep -q 'billing_email_spell_open' apps/backend/src/career_forge/db/models/user.py
check grep -q 'create_portal_session' apps/backend/src/career_forge/services/stripe_billing.py
check grep -q '"/portal"' apps/backend/src/career_forge/api/billing.py
check grep -q 'payment_method_update' apps/backend/src/career_forge/services/stripe_billing.py
check grep -q 'def send_billing' apps/backend/src/career_forge/services/mailer.py
check test -f apps/frontend/src/app/billing/card/page.tsx
check grep -q 'ProductEntryGate' apps/frontend/src/app/billing/card/page.tsx
check grep -q 'startBillingPortal' apps/frontend/src/lib/api-client.ts
check file_lacks 'recordRoadmapPresence' apps/frontend/src/app/billing/card/BillingCardRedirect.tsx
check file_lacks 'recordRoadmapPresence' apps/frontend/src/lib/billing-card.ts
check test -f apps/backend/alembic/versions/023_ui_locale.py
check grep -q 'ui_locale' apps/backend/src/career_forge/db/models/user.py
check grep -q '"/locale"' apps/backend/src/career_forge/api/me_profile.py
check grep -q 'cf_locale' apps/frontend/src/lib/locale.ts
check grep -q 'next-intl' apps/frontend/package.json
check grep -q 'LocaleSwitch' apps/frontend/src/components/marketing/welcome/Navbar.tsx
check grep -q 'LocaleSwitch' apps/frontend/src/components/account/AccountPage.tsx
check grep -q 'StudioArea' 'apps/frontend/src/app/(setup)/layout.tsx'
check grep -q 'StudioArea' 'apps/frontend/src/app/(artifact)/layout.tsx'
check file_lacks 'data-area="studio"' apps/frontend/src/app/globals.css
check grep -q 'locale="en"' apps/frontend/src/app/operator/layout.tsx
check grep -q 'updateMyLocale' apps/frontend/src/lib/api-client.ts
check test -f apps/backend/alembic/versions/032_learner_feedback_notes.py
check grep -q 'learner_feedback_notes' apps/backend/src/career_forge/db/models/learner_feedback.py
check grep -q '"/feedback"' apps/backend/src/career_forge/api/feedback.py
check grep -q 'feedback-notes' apps/backend/src/career_forge/api/operator.py
check grep -q 'FEEDBACK_NOTIFY_EMAIL' docker-compose.yml
check test -f apps/backend/alembic/versions/034_learner_agent_credentials.py
check grep -q 'learner_agent_credentials' apps/backend/src/career_forge/db/models/learner_agent_credential.py
check grep -q '"/agent-credentials"' apps/backend/src/career_forge/api/agent_credentials.py
check test ! -f apps/backend/src/career_forge/api/agent.py
check test ! -f apps/backend/src/career_forge/api/coding_agent_connect.py
check test -f apps/backend/src/career_forge/api/mcp.py
check test -f apps/backend/src/career_forge/api/oauth.py
check test -f apps/backend/alembic/versions/039_coding_agent_oauth.py
check grep -q '"list_roadmaps"' apps/backend/src/career_forge/api/mcp.py
check grep -q '"read_roadmap"' apps/backend/src/career_forge/api/mcp.py
check grep -q '"set_checklist_item"' apps/backend/src/career_forge/api/mcp.py
check grep -q '"teach_next_node"' apps/backend/src/career_forge/api/mcp.py
check grep -q '"/mcp"' apps/backend/src/career_forge/api/mcp.py
check grep -q 'structuredContent' apps/backend/src/career_forge/api/mcp.py
check grep -q 'isError' apps/backend/src/career_forge/api/mcp.py
check grep -q 'ensure_ascii=False' apps/backend/src/career_forge/api/mcp.py
check grep -q '"/mcp"' apps/backend/src/career_forge/auth/middleware.py
check grep -q '"oauth"' apps/frontend/api-proxy-rewrites.mjs
check grep -q '"mcp"' apps/frontend/api-proxy-rewrites.mjs
check test -f apps/frontend/src/app/\(setup\)/coding-agent/connect/page.tsx
check test ! -d apps/frontend/src/app/\(setup\)/coding-agent/connect/\[visitId\]
check grep -q 'codingAgent' apps/frontend/src/components/studio/StudioTopbar.tsx
check grep -q 'coding-agent' apps/frontend/src/app/\(setup\)/coding-agent/page.tsx
check test -f apps/backend/src/career_forge/auth/email_session.py
check test -f apps/backend/src/career_forge/auth/csrf.py
check test -f apps/backend/src/career_forge/db/models/pending_email_adopt.py
check test -f apps/backend/src/career_forge/services/pending_email_adopt.py
check test -f apps/backend/alembic/versions/041_pending_email_adopt.py
check grep -q 'cf_email_session' apps/backend/src/career_forge/config.py
check grep -q 'pending-adopt/switch' apps/backend/src/career_forge/api/auth.py
check grep -q 'SessionProbeResponse' apps/backend/src/career_forge/api/auth.py
check grep -q 'loadEmailIdentitySession' apps/frontend/src/lib/user-session.ts
check file_lacks 'career-forge.access-token' apps/frontend/src/lib/api-client.ts
check grep -q 'EmailSessionHydrator' apps/frontend/src/app/layout.tsx

# LABS01-251: studio, privacy and official assessments
check test -f apps/backend/alembic/versions/042_privacy_controls.py
check test -f apps/backend/alembic/versions/043_roadmap_history.py
check test -f apps/backend/alembic/versions/044_study_assistance.py
check test -f apps/backend/alembic/versions/045_discard_private_text.py
check test -f apps/backend/alembic/versions/046_deletion_receipt.py
check test -f apps/backend/alembic/versions/047_reminder_schedule.py
check test -f apps/backend/alembic/versions/048_generated_skill_owner.py
check test -f apps/backend/alembic/versions/049_cv_removed.py
check grep -q '"/desk"' apps/backend/src/career_forge/api/study.py
check grep -q '"/position"' apps/backend/src/career_forge/api/study.py
check grep -q '"/evidence"' apps/backend/src/career_forge/api/study.py
check grep -q '"/conversation"' apps/backend/src/career_forge/api/tutor.py
check grep -q '"/conversation"' apps/backend/src/career_forge/api/mentor.py
check grep -q '"/summary"' apps/backend/src/career_forge/api/billing.py
check grep -q '"/attempt"' apps/backend/src/career_forge/api/validation.py
check grep -q '"/shares"' apps/backend/src/career_forge/api/me_forges.py
check grep -q '"/forges/{public_id}/share-preview"' apps/backend/src/career_forge/api/me_forges.py
check grep -q '"/privacy"' apps/backend/src/career_forge/api/privacy.py
check grep -q '"/privacy/cv"' apps/backend/src/career_forge/api/privacy.py
check grep -q '"/privacy/deletion-request"' apps/backend/src/career_forge/api/privacy.py
check grep -q '"/conversations"' apps/backend/src/career_forge/api/privacy.py
check grep -q '"/export"' apps/backend/src/career_forge/api/privacy.py
check test -f apps/backend/scripts/complete_deletion.py
check test -f apps/backend/scripts/continuity_sweep.py
check test -f apps/backend/src/career_forge/services/account_erasure.py
check grep -q 'hide_parameters=True' apps/backend/src/career_forge/db/session.py
check grep -q 'def off_loop_then_release' apps/backend/src/career_forge/db/session.py
check grep -q 'off_loop' apps/backend/src/career_forge/ai/executor.py
check grep -q 'ASSESSMENT_MODEL' .env.example
check grep -q 'ASSESSMENT_MODEL' docker-compose.yml
check grep -q 'ASSESSMENT_MODEL' docker-compose.prod.yml
check test -f 'apps/frontend/src/app/(artifact)/study/page.tsx'
check test -f 'apps/frontend/src/app/(setup)/account/page.tsx'
check test -f 'apps/frontend/src/app/(setup)/account/preferences/page.tsx'
check test -f 'apps/frontend/src/app/(setup)/account/subscription/page.tsx'
check test -f 'apps/frontend/src/app/(setup)/privacy/page.tsx'
check test -f 'apps/frontend/src/app/(setup)/forges/page.tsx'
check file_lacks 'node.tasks.length > 0 &&' 'apps/frontend/src/app/(artifact)/study/StudyDeskContent.tsx'
check grep -q 'holdPage' apps/frontend/src/components/assistant/AssistantDrawer.tsx
check test -f docs/decisions/ADR-013-official-assessments-per-roadmap.md
check test -f docs/decisions/ADR-014-study-and-assistance.md
check test -f docs/decisions/ADR-015-learner-data-control.md
check test -f docs/decisions/ADR-016-express-diagnosis.md
check test -f docs/decisions/ADR-017-studio-identity.md
check test -f docs/decisions/ADR-018-account-reminders-subscription.md
check compgen -G 'docs/decisions/ADR-019-*.md'

# No legacy app paths (exclude harness docs that mention the ban)
LEGACY_EXCLUDE='(REPO-STRUCTURE|end-task-workflow|AGENT-LIFECYCLE|AGENT-DELIVERY|agent-verify\.sh)'
LEGACY_FILES=$(git grep -IlE 'apps/(api|web)' -- '*.md' '*.yml' '*.yaml' '*.sh' 'Makefile' '*.mdc' '*.toml' '*.json' 2>/dev/null | grep -vE "${LEGACY_EXCLUDE}" || true)
if [ -n "${LEGACY_FILES}" ]; then
  echo "  FAIL: legacy apps/api or apps/web references found"
  echo "${LEGACY_FILES}"
  exit 1
else
  checks=$((checks + 1))
  passed=$((passed + 1))
  echo "  OK: no legacy apps/api or apps/web references"
fi


API_URL="${BACKEND_URL:-${API_URL:-http://localhost:8000}}"
if curl -sf "${API_URL}/health" >/dev/null 2>&1; then
  checks=$((checks + 1))
  if curl -sf "${API_URL}/health" | python3 -c '
import json, sys
data = json.load(sys.stdin)
assert data["service"] == "career-forge-api"
assert "database" in data
print("runtime health ok")
'; then
    passed=$((passed + 1))
    echo "  OK: API /health runtime check"
    db_status="connected"
  else
    echo "  FAIL: API /health payload"
    exit 1
  fi
else
  db_status="skipped"
  echo "  SKIP: API not running — start with: docker compose up -d"
fi

python3 - <<PY
import json
print(json.dumps({
  "status": "VERIFIED",
  "checks": "harness+monorepo+structure",
  "api_runtime": "${db_status}"
}))
PY

echo "agent-verify: VERIFIED ($passed/$checks checks)"
