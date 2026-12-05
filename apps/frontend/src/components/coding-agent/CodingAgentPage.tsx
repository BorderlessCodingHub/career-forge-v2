"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { listLearnerAgentCredentials, revokeLearnerAgentCredential } from "@/lib/api-client";
import type { LearnerAgentCredentialSummary } from "@/types/contracts";
import { hasEmailIdentity } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "ready";

const APP_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "/career-forge").replace(/\/$/, "");

function connectPrompt(locale: string, app: string): string {
  if (locale === "pt-BR") {
    return [
      "Conecte este cliente ao Career Forge. Não me mostre o claim nem o segredo.",
      "",
      `Este site: ${app}`,
      "",
      "Use só este site. São chamadas HTTP. Envie um User-Agent de navegador em toda chamada. Um 403 da Cloudflare significa que o User-Agent foi bloqueado: corrija e repita a mesma chamada. Não comece uma visita nova.",
      "",
      "Comece aqui. Não procure uma credencial nesta máquina antes.",
      "",
      `1. POST ${app}/agent/connect`,
      'Body: {"name":"<o nome deste cliente>"}',
      "Sem header Authorization.",
      "2. Guarde id, claim e visit_path na memória. O claim não é a credencial. Nunca imprima o claim nem o segredo.",
      `3. Abra o navegador da usuária com o abridor do sistema (xdg-open, open ou start) em ${app} seguido imediatamente de visit_path.`,
      `A forma é ${app}/coding-agent/connect/<id>.`,
      "Um navegador embutido ou automatizado não vale para Permitir.",
      "4. Diga para eu entrar nessa página se eu estiver fora e depois clicar em Permitir.",
      `5. Consulte GET ${app}/agent/connect/<id> a cada poucos segundos.`,
      "Header: Authorization: Bearer <claim>",
      "Header: Accept: application/json",
      "Header: User-Agent: um User-Agent de navegador",
      "Um 401 antes de qualquer segredo significa que Permitir ainda não aconteceu. Continue nesta mesma visita.",
      "6. No primeiro body que contiver secret: grave na hora num arquivo privado que só esta usuária pode ler, modo 0600 no Unix. Nunca imprima. Nunca repita este GET. Envie depois como Authorization: Bearer <secret>.",
      "Um 410 significa que eu recusei ou saí. Pare. Faça um POST novo só quando eu pedir para conectar de novo.",
      "Se um segredo voltou e você não guardou, faça um POST novo.",
      `7. Confirme com GET ${app}/agent/roadmaps e Authorization: Bearer <secret>. Uma falha aqui não começa uma conexão nova.`,
      "Depois você lê o Roadmap ativo e marca uma Task ou uma Reference:",
      `GET ${app}/agent/roadmap`,
      `PATCH ${app}/agent/roadmap/nodes/<node_id>/checklist`,
      'Body: {"item_type":"task","item_id":"<id>","done":true}',
      "item_type é task ou reference. Um item por chamada. Um Node bloqueado é recusado.",
    ].join("\n");
  }
  return [
    "Connect this client to Career Forge. Do not show me the claim or the secret.",
    "",
    `This site: ${app}`,
    "",
    "Use only this site. These are HTTP calls. Send a browser User-Agent on every call. A Cloudflare 403 means the User-Agent was blocked: fix it and retry that same request. Do not start a new visit.",
    "",
    "Start here. Do not search this machine for a credential first.",
    "",
    `1. POST ${app}/agent/connect`,
    'Body: {"name":"<the name of this client>"}',
    "No Authorization header.",
    "2. Keep id, claim, and visit_path in memory. The claim is not the credential. Never print the claim or the secret.",
    `3. Open the user's own browser with the system opener (xdg-open, open, or start) at ${app} immediately followed by visit_path.`,
    `The shape is ${app}/coding-agent/connect/<id>.`,
    "An embedded or automated browser does not count for Allow.",
    "4. Tell me to sign in on that page if I am signed out, then click Allow.",
    `5. Poll GET ${app}/agent/connect/<id> every few seconds.`,
    "Header: Authorization: Bearer <claim>",
    "Header: Accept: application/json",
    "Header: User-Agent: a browser User-Agent",
    "A 401 before any secret means Allow has not happened. Keep polling this same visit.",
    "6. The first body that contains secret: write it immediately to a private file that only this user can read, mode 0600 on Unix. Never print it. Never repeat this GET. Send it later as Authorization: Bearer <secret>.",
    "A 410 means I refused or left. Stop. Start a new POST only when I ask to connect again.",
    "If a secret was returned and you did not store it, start a new POST.",
    `7. Confirm with GET ${app}/agent/roadmaps and Authorization: Bearer <secret>. A failure there does not start a new connect.`,
    "Then you can read the active Roadmap and mark one Task or one Reference:",
    `GET ${app}/agent/roadmap`,
    `PATCH ${app}/agent/roadmap/nodes/<node_id>/checklist`,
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
  const prompt = connectPrompt(locale, appBase);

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
