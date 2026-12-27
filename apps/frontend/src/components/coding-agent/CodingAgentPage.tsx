"use client";

import { Check, Copy, Terminal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { AccountScreen } from "@/components/account/parts";
import { EditorPanel } from "@/components/coding-agent/EditorPanel";
import { Button } from "@/components/ui";
import { InlineConfirm } from "@/components/ui/InlineConfirm";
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

/** To the second, since two authorizations may share the minute. */
function formatInstant(iso: string): string {
  return `${new Date(iso).toISOString().slice(0, 19).replace("T", " ")} UTC`;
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
    <AccountScreen
      back={{ href: "/account", label: t("account") }}
      title={t("title")}
      lead={t("intro")}
      data-testid="coding-agent"
    >
      <div className="ac-grid">
        <section className="st-panel ac-panel" aria-label={t("manualTitle")} data-testid="coding-agent-manual">
          <h2>{t("manualTitle")}</h2>
          <p className="ac-detail">{t("manualIntro")}</p>
          {phase === "ready" ? (
            <div role="group" aria-label={t("chooseClient")}>
              <div className="ac-clients">
                {CLIENTS.map((client) => {
                  const selected = issued?.clientId === client.id;
                  return (
                    <button
                      key={client.id}
                      type="button"
                      data-testid={`coding-agent-choose-${client.id}`}
                      aria-pressed={selected}
                      disabled={creatingId !== null || confirming}
                      onClick={() => void chooseClient(client.id, client.label)}
                    >
                      <Terminal className="h-5 w-5 shrink-0" aria-hidden />
                      {client.label}
                      {selected ? <Check className="h-[17px] w-[17px]" aria-hidden /> : null}
                    </button>
                  );
                })}
              </div>
              {command ? (
                <div className="mt-5" data-testid="coding-agent-commands">
                  <div className="ac-between">
                    <h3>{command.client}</h3>
                    <Button
                      type="button"
                      data-testid={`coding-agent-command-copy-${command.id}`}
                      onClick={() => void copyCommand(command.id, command.text)}
                    >
                      {copiedId === command.id ? t("manualCopied") : t("manualCopy")}
                      <Copy className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                  <pre
                    className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg border border-border bg-bg p-4 font-mono text-xs leading-5 text-text-primary"
                    data-testid={`coding-agent-command-${command.id}`}
                  >
                    {command.text}
                  </pre>
                </div>
              ) : null}
            </div>
          ) : null}
          {phase === "signed-out" ? <p data-testid="coding-agent-blocked">{t("signedOut")}</p> : null}
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-text-secondary">
            <li>{t("manualStepOpen")}</li>
            <li>{t("manualStepPaste")}</li>
            <li>{t("manualStepSignIn")}</li>
            <li>{t("manualStepAllow")}</li>
            <li>{t("manualStepClose")}</li>
            <li>{t("manualStepRevoke")}</li>
          </ol>
        </section>

        <div className="ac-stack">
        {phase === "ready" ? <EditorPanel /> : null}
      {phase === "ready" ? (
        <section className="st-panel ac-panel" aria-label={t("live")}>
          <div className="ac-between">
            <h2>{t("live")}</h2>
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
            <InlineConfirm
              prompt={t("revokeAllPrompt")}
              cancelLabel={t("cancelRevokeAll")}
              confirmLabel={bulkRevoke === "pending" ? t("revokingAll") : t("confirmRevokeAll")}
              busy={bulkRevoke === "pending"}
              onCancel={cancelRevokeAll}
              onConfirm={() => void revokeAll()}
            />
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
            <ul data-testid="coding-agent-list">
              {credentials.map((row) => (
                <li
                  key={row.id}
                  className="ac-row"
                  data-testid="coding-agent-credential"
                >
                  <Terminal className="h-5 w-5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1" id={`credential-${row.id}`}>
                    <strong className="block">{row.name}</strong>
                    {/* The same client can appear twice. The code and the dates tell them apart. */}
                    <span className="mt-1 block text-xs text-text-secondary">
                      {t("authorization", { code: row.id.slice(0, 8) })}
                    </span>
                    <time
                      dateTime={row.created_at}
                      className="block text-xs text-text-secondary"
                    >
                      {t("allowedAt", { date: formatInstant(row.created_at) })}
                    </time>
                    <span className="block text-xs text-text-secondary">
                      {row.last_used_at
                        ? t("lastUsed", { date: formatInstant(row.last_used_at) })
                        : t("neverUsed")}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={revokingId === row.id || confirming}
                    data-testid={`coding-agent-revoke-${row.id}`}
                    aria-describedby={`credential-${row.id}`}
                    onClick={() => void revoke(row.id)}
                  >
                    {t("revoke")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
        </div>
      </div>
    </AccountScreen>
  );
}
