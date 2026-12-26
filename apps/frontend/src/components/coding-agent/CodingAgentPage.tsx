"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import {
  createLearnerAgentCredential,
  listLearnerAgentCredentials,
  revokeAllLearnerAgentCredentials,
  revokeLearnerAgentCredential,
} from "@/lib/api-client";
import type { LearnerAgentCredentialSummary } from "@/types/contracts";
import { loadEmailIdentitySession } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "ready";

const APP_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "/career-forge").replace(/\/$/, "");

type ConnectCommand = { id: string; client: string; text: string };

const CLIENTS = [
  { id: "cursor", label: "Cursor" },
  { id: "claude", label: "Claude Code" },
  { id: "codex", label: "Codex" },
  { id: "opencode", label: "OpenCode" },
] as const;

type ClientId = (typeof CLIENTS)[number]["id"];

function connectCommands(app: string, secret: string): ConnectCommand[] {
  const url = `${app}/mcp`;
  const header = `Bearer ${secret}`;
  return [
    {
      id: "cursor",
      client: "Cursor",
      text: [
        "Add this entry inside mcpServers in ~/.cursor/mcp.json. Leave every other server as it is.",
        "{",
        '  "career-forge": {',
        `    "url": "${url}",`,
        '    "headers": {',
        `      "Authorization": "${header}"`,
        "    }",
        "  }",
        "}",
      ].join("\n"),
    },
    {
      id: "claude",
      client: "Claude Code",
      text: `claude mcp add --transport http --scope user career-forge ${url} --header "Authorization: ${header}"`,
    },
    {
      id: "codex",
      client: "Codex",
      text: [
        "Add this to ~/.codex/config.toml. Leave every other server as it is.",
        "[mcp_servers.career-forge]",
        `url = "${url}"`,
        `http_headers = { Authorization = "${header}" }`,
      ].join("\n"),
    },
    {
      id: "opencode",
      client: "OpenCode",
      text: [
        "{",
        '  "career-forge": {',
        '    "type": "remote",',
        `    "url": "${url}",`,
        '    "headers": {',
        `      "Authorization": "${header}"`,
        "    }",
        "  }",
        "}",
      ].join("\n"),
    },
  ];
}

function formatAllowedAt(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}

export function CodingAgentPage() {
  const t = useTranslations("codingAgent");
  const [phase, setPhase] = useState<Phase>("loading");
  const [credentials, setCredentials] = useState<LearnerAgentCredentialSummary[]>([]);
  const [error, setError] = useState<
    "listFailed" | "failed" | "createFailed" | "revokeAllFailed" | null
  >(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [bulkRevoke, setBulkRevoke] = useState<"idle" | "confirm" | "pending" | "done">("idle");
  const confirming = bulkRevoke === "confirm" || bulkRevoke === "pending";
  const revokeAllButton = useRef<HTMLButtonElement>(null);
  const [appBase, setAppBase] = useState(APP_BASE_PATH);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [creatingId, setCreatingId] = useState<ClientId | null>(null);
  const [issued, setIssued] = useState<{ id: string; secret: string; clientId: ClientId } | null>(
    null,
  );
  const command = issued
    ? connectCommands(appBase, issued.secret).find((entry) => entry.id === issued.clientId)
    : undefined;

  useEffect(() => {
    setAppBase(`${window.location.origin}${APP_BASE_PATH}`);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadEmailIdentitySession()
      .then((externalId) => {
        if (cancelled) return;
        if (!externalId) {
          setPhase("signed-out");
          return;
        }
        return listLearnerAgentCredentials();
      })
      .then((rows) => {
        if (cancelled || !rows) return;
        setCredentials(rows);
        setPhase("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setError("listFailed");
        setPhase("ready");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function copyCommand(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
    } catch {
      setCopiedId(null);
    }
  }

  async function revoke(id: string) {
    setRevokingId(id);
    setError(null);
    try {
      await revokeLearnerAgentCredential(id);
      setCredentials((current) => current.filter((row) => row.id !== id));
      setIssued((current) => (current?.id === id ? null : current));
    } catch {
      setError("failed");
    } finally {
      setRevokingId(null);
    }
  }

  function cancelRevokeAll() {
    setBulkRevoke("idle");
    setError(null);
    revokeAllButton.current?.focus();
  }

  async function revokeAll() {
    setBulkRevoke("pending");
    setError(null);
    try {
      await revokeAllLearnerAgentCredentials();
      setIssued(null);
      setCredentials([]);
      setBulkRevoke("done");
    } catch {
      setError("revokeAllFailed");
      setBulkRevoke("confirm");
    }
  }

  async function chooseClient(clientId: ClientId, name: string) {
    setCreatingId(clientId);
    setError(null);
    try {
      const created = await createLearnerAgentCredential(name);
      setCredentials((current) => [
        ...current,
        { id: created.id, name: created.name, created_at: created.created_at },
      ]);
      setIssued({ id: created.id, secret: created.secret, clientId });
    } catch {
      setError("createFailed");
    } finally {
      setCreatingId(null);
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
      </section>

      {phase === "ready" ? (
        <div className="mt-8" role="group" aria-label={t("chooseClient")}>
          <div className="flex flex-wrap gap-2">
            {CLIENTS.map((client) => {
              const selected = issued?.clientId === client.id;
              return (
                <button
                  key={client.id}
                  type="button"
                  data-testid={`coding-agent-choose-${client.id}`}
                  aria-pressed={selected}
                  disabled={creatingId !== null || confirming}
                  className={`inline-flex h-9 items-center rounded-md border px-4 text-xs font-medium disabled:opacity-50 ${
                    selected
                      ? "border-accent bg-surface text-text-primary"
                      : "border-border text-text-secondary hover:border-accent/40 hover:bg-surface hover:text-text-primary"
                  }`}
                  onClick={() => void chooseClient(client.id, client.label)}
                >
                  {client.label}
                </button>
              );
            })}
          </div>
          {command ? (
            <div className="mt-4" data-testid="coding-agent-commands">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-text-primary">{command.client}</h3>
                <button
                  type="button"
                  data-testid={`coding-agent-command-copy-${command.id}`}
                  className="text-sm font-medium text-text-secondary hover:text-text-primary"
                  onClick={() => void copyCommand(command.id, command.text)}
                >
                  {copiedId === command.id ? t("manualCopied") : t("manualCopy")}
                </button>
              </div>
              <pre
                className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-md border border-border bg-surface px-3 py-3 font-mono text-xs leading-5 text-text-primary"
                data-testid={`coding-agent-command-${command.id}`}
              >
                {command.text}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {phase === "signed-out" ? (
        <p className="mt-6 text-sm text-text-secondary" data-testid="coding-agent-blocked">
          {t("signedOut")}
        </p>
      ) : null}

      {phase === "ready" ? (
        <section className="mt-8" aria-label={t("live")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-text-primary">{t("live")}</h2>
            {credentials.length > 0 ? (
              <button
                ref={revokeAllButton}
                type="button"
                aria-expanded={confirming}
                disabled={revokingId !== null || creatingId !== null || bulkRevoke === "pending"}
                className="py-2 text-sm font-medium text-warning hover:underline disabled:opacity-50"
                onClick={() => {
                  if (confirming) return cancelRevokeAll();
                  setError(null);
                  setBulkRevoke("confirm");
                }}
              >
                {t("revokeAll")}
              </button>
            ) : null}
          </div>
          {confirming ? (
            <div
              role="group"
              aria-labelledby="revoke-all-prompt"
              aria-busy={bulkRevoke === "pending"}
              className="mt-3 rounded-md border border-border bg-surface p-4"
              onKeyDown={(event) => {
                if (event.key === "Escape" && bulkRevoke === "confirm") cancelRevokeAll();
              }}
            >
              <p id="revoke-all-prompt" className="text-sm leading-6 text-text-primary">
                {t("revokeAllPrompt")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  autoFocus
                  disabled={bulkRevoke === "pending"}
                  onClick={cancelRevokeAll}
                >
                  {t("cancelRevokeAll")}
                </Button>
                <Button type="button" disabled={bulkRevoke === "pending"} onClick={revokeAll}>
                  {bulkRevoke === "pending" ? t("revokingAll") : t("confirmRevokeAll")}
                </Button>
              </div>
            </div>
          ) : null}
          {error ? (
            <p className="mt-3 text-sm text-warning" role="alert" data-testid="coding-agent-error">
              {t(error)}
            </p>
          ) : null}
          {credentials.length === 0 ? (
            <p
              role="status"
              className="mt-3 text-sm text-text-secondary"
              data-testid="coding-agent-empty"
            >
              {bulkRevoke === "done" ? t("revokedAll") : t("empty")}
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
                    disabled={revokingId === row.id || confirming}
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
