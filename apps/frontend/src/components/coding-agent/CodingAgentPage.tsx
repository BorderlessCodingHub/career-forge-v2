"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { listLearnerAgentCredentials, revokeLearnerAgentCredential } from "@/lib/api-client";
import type { LearnerAgentCredentialSummary } from "@/types/contracts";
import { hasEmailIdentity } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "ready";

const APP_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "/career-forge").replace(/\/$/, "");

function configuredAgentApiBase(): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_BACKEND_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "";
  return fromEnv.replace(/\/$/, "");
}

function connectPrompt(locale: string, api: string, app: string): string {
  if (locale === "pt-BR") {
    return [
      "Conecte este cliente ao Career Forge. Não me mostre o claim nem o segredo.",
      "",
      `API: ${api}`,
      `App: ${app}`,
      "",
      `1. POST ${api}/agent/connect`,
      'Body: {"name":"<o nome deste cliente>"}',
      "Sem header Authorization.",
      "2. Guarde id e claim da resposta. O claim não é a credencial.",
      `3. Abra ${app} seguido de visit_path no meu navegador. visit_path tem a forma /coding-agent/connect/<id>.`,
      "4. Espere até eu clicar em Permitir nessa página. Se eu estiver fora, eu entro nessa mesma página antes.",
      `5. GET ${api}/agent/connect/<id>`,
      "Header: Authorization: Bearer <claim>",
      "6. Guarde secret da resposta. Envie depois como Authorization: Bearer <secret>. Nunca imprima.",
      "7. Com esse header você lista meus Roadmaps, lê o ativo e marca uma Task ou uma Reference:",
      `GET ${api}/agent/roadmaps`,
      `GET ${api}/agent/roadmap`,
      `PATCH ${api}/agent/roadmap/nodes/<node_id>/checklist`,
      'Body: {"item_type":"task","item_id":"<id>","done":true}',
      "item_type é task ou reference. Um item por chamada. Um Node bloqueado é recusado.",
    ].join("\n");
  }
  return [
    "Connect this client to Career Forge. Do not show me the claim or the secret.",
    "",
    `API: ${api}`,
    `App: ${app}`,
    "",
    `1. POST ${api}/agent/connect`,
    'Body: {"name":"<the name of this client>"}',
    "No Authorization header.",
    "2. Keep id and claim from the response. The claim is not the credential.",
    `3. Open ${app} followed by visit_path in my browser. visit_path looks like /coding-agent/connect/<id>.`,
    "4. Wait until I click Allow on that page. If I am signed out, I sign in on that same page first.",
    `5. GET ${api}/agent/connect/<id>`,
    "Header: Authorization: Bearer <claim>",
    "6. Store secret from the response. Send it later as Authorization: Bearer <secret>. Never print it.",
    "7. With that header you can list my Roadmaps, read the active one, and mark one Task or one Reference:",
    `GET ${api}/agent/roadmaps`,
    `GET ${api}/agent/roadmap`,
    `PATCH ${api}/agent/roadmap/nodes/<node_id>/checklist`,
    'Body: {"item_type":"task","item_id":"<id>","done":true}',
    "item_type is task or reference. One item per call. A locked Node is refused.",
  ].join("\n");
}

function formatAllowedAt(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}

export function CodingAgentPage() {
  const t = useTranslations("codingAgent");
  const locale = useLocale();
  const [phase, setPhase] = useState<Phase>("loading");
  const [credentials, setCredentials] = useState<LearnerAgentCredentialSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [appBase, setAppBase] = useState(APP_BASE_PATH);
  const [copied, setCopied] = useState(false);
  const prompt = connectPrompt(locale, configuredAgentApiBase() || appBase, appBase);

  useEffect(() => {
    setAppBase(`${window.location.origin}${APP_BASE_PATH}`);
  }, []);

  useEffect(() => {
    if (!hasEmailIdentity()) {
      setPhase("signed-out");
      return;
    }
    let cancelled = false;
    void listLearnerAgentCredentials()
      .then((rows) => {
        if (cancelled) return;
        setCredentials(rows);
        setPhase("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setError(t("listFailed"));
        setPhase("ready");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function revoke(id: string) {
    setRevokingId(id);
    setError(null);
    try {
      await revokeLearnerAgentCredential(id);
      setCredentials((current) => current.filter((row) => row.id !== id));
    } catch {
      setError(t("failed"));
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-6 py-10" data-testid="coding-agent">
      <h1 className="text-2xl font-semibold text-text-primary">{t("title")}</h1>
      <p className="mt-3 text-sm leading-6 text-text-secondary">{t("intro")}</p>

      <section className="mt-8" aria-label={t("manualTitle")} data-testid="coding-agent-manual">
        <h2 className="text-sm font-medium text-text-primary">{t("manualTitle")}</h2>
        <p className="mt-3 text-sm leading-6 text-text-secondary">{t("manualIntro")}</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-text-secondary">
          <li>{t("manualStepOpen")}</li>
          <li>{t("manualStepPaste")}</li>
          <li>{t("manualStepSignIn")}</li>
          <li>{t("manualStepAllow")}</li>
          <li>{t("manualStepClose")}</li>
          <li>{t("manualStepRevoke")}</li>
        </ol>
        <div className="mt-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-medium text-text-primary">{t("manualPromptLabel")}</h3>
            <button
              type="button"
              data-testid="coding-agent-manual-copy"
              className="text-sm font-medium text-text-secondary hover:text-text-primary"
              onClick={() => void copyPrompt()}
            >
              {copied ? t("manualCopied") : t("manualCopy")}
            </button>
          </div>
          <pre
            className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-md border border-border bg-surface px-3 py-3 font-mono text-xs leading-5 text-text-primary"
            data-testid="coding-agent-manual-prompt"
          >{prompt}</pre>
        </div>
      </section>

      {phase === "signed-out" ? (
        <p className="mt-6 text-sm text-text-secondary" data-testid="coding-agent-blocked">
          {t("signedOut")}
        </p>
      ) : null}

      {phase === "ready" ? (
        <section className="mt-8" aria-label={t("live")}>
          <h2 className="text-sm font-medium text-text-primary">{t("live")}</h2>
          {error ? (
            <p className="mt-3 text-sm text-warning" role="alert" data-testid="coding-agent-error">
              {error}
            </p>
          ) : null}
          {credentials.length === 0 ? (
            <p className="mt-3 text-sm text-text-secondary" data-testid="coding-agent-empty">
              {t("empty")}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border border-y border-border" data-testid="coding-agent-list">
              {credentials.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-4 py-3"
                  data-testid="coding-agent-credential"
                >
                  <span className="min-w-0">
                    <span className="block text-sm text-text-primary">{row.name}</span>
                    <time
                      dateTime={row.created_at}
                      className="mt-1 block text-xs text-text-secondary"
                    >
                      {formatAllowedAt(row.created_at)}
                    </time>
                  </span>
                  <button
                    type="button"
                    disabled={revokingId === row.id}
                    data-testid={`coding-agent-revoke-${row.id}`}
                    className="text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-50"
                    onClick={() => void revoke(row.id)}
                  >
                    {t("revoke")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </main>
  );
}
