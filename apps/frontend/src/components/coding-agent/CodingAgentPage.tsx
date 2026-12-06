"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import {
  createLearnerAgentCredential,
  listLearnerAgentCredentials,
  revokeLearnerAgentCredential,
} from "@/lib/api-client";
import type { LearnerAgentCredentialSummary } from "@/types/contracts";
import { hasEmailIdentity } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "ready";

const APP_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "/career-forge").replace(/\/$/, "");

type ConnectCommand = { id: string; client: string; text: string };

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
      client: "Codex CLI",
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
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [appBase, setAppBase] = useState(APP_BASE_PATH);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [agentName, setAgentName] = useState("");
  const [creating, setCreating] = useState(false);
  const [issued, setIssued] = useState<{ id: string; secret: string } | null>(null);
  const commands = issued ? connectCommands(appBase, issued.secret) : [];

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
      setError(t("failed"));
    } finally {
      setRevokingId(null);
    }
  }

  async function createCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await createLearnerAgentCredential(agentName);
      setCredentials((current) => [
        ...current,
        { id: created.id, name: created.name, created_at: created.created_at },
      ]);
      setIssued({ id: created.id, secret: created.secret });
      setAgentName("");
    } catch {
      setError(t("createFailed"));
    } finally {
      setCreating(false);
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
        {commands.length > 0 ? (
        <div className="mt-4 space-y-4" data-testid="coding-agent-commands">
          <h3 className="text-sm font-medium text-text-primary">{t("manualPromptLabel")}</h3>
          {commands.map((command) => (
            <div key={command.id}>
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm text-text-primary">{command.client}</h4>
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
              >{command.text}</pre>
            </div>
          ))}
        </div>
        ) : null}
      </section>

      {phase === "ready" ? (
        <form className="mt-8" onSubmit={(event) => void createCredential(event)}>
          <label className="block text-sm font-medium text-text-primary" htmlFor="coding-agent-name">
            {t("nameLabel")}
          </label>
          <input
            id="coding-agent-name"
            data-testid="coding-agent-name"
            value={agentName}
            onChange={(event) => setAgentName(event.target.value)}
            className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-primary"
          />
          <button
            type="submit"
            data-testid="coding-agent-create"
            disabled={creating}
            className="mt-3 text-sm font-medium text-text-primary disabled:opacity-50"
          >
            {t("create")}
          </button>
        </form>
      ) : null}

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
