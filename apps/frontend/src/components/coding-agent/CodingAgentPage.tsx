"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import {
  createLearnerAgentCredential,
  listLearnerAgentCredentials,
  requestLearnerAgentCode,
  revokeLearnerAgentCredential,
} from "@/lib/api-client";
import type { LearnerAgentCredentialSummary } from "@/types/contracts";
import { hasEmailIdentity } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "ready";

export function CodingAgentPage() {
  const t = useTranslations("codingAgent");
  const [phase, setPhase] = useState<Phase>("loading");
  const [credentials, setCredentials] = useState<LearnerAgentCredentialSummary[]>([]);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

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

  async function sendCode() {
    setSendingCode(true);
    setError(null);
    try {
      await requestLearnerAgentCode();
      setCodeSent(true);
    } catch {
      setCodeSent(false);
      setError(t("codeFailed"));
    } finally {
      setSendingCode(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const hasPassword = password !== "";
    const hasCode = code.trim() !== "";
    if (!trimmedName) return;
    if (hasPassword && hasCode) {
      setError(t("bothProofs"));
      return;
    }
    if (!hasPassword && !hasCode) {
      setError(t("proofRequired"));
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await createLearnerAgentCredential(
        hasPassword
          ? { name: trimmedName, password }
          : { name: trimmedName, code: code.trim() },
      );
      setSecret(created.secret);
      setPassword("");
      setCode("");
      setName("");
      setCredentials((rows) => [
        ...rows,
        {
          id: created.id,
          name: created.name,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch {
      setError(t("failed"));
    } finally {
      setCreating(false);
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

      {phase === "signed-out" ? (
        <p className="mt-6 text-sm text-text-secondary" data-testid="coding-agent-blocked">
          {t("signedOut")}
        </p>
      ) : null}

      {phase === "ready" ? (
        <>
          <form className="mt-6" onSubmit={(event) => void create(event)}>
            <label className="block text-xs uppercase tracking-widest text-text-muted" htmlFor="coding-agent-name">
              {t("nameLabel")}
            </label>
            <input
              id="coding-agent-name"
              value={name}
              maxLength={80}
              disabled={creating}
              data-testid="coding-agent-name"
              className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-accent-mint"
              onChange={(event) => setName(event.target.value)}
            />
            <label className="mt-5 block text-xs uppercase tracking-widest text-text-muted" htmlFor="coding-agent-password">
              {t("passwordLabel")}
            </label>
            <input
              id="coding-agent-password"
              type="password"
              value={password}
              autoComplete="current-password"
              disabled={creating}
              data-testid="coding-agent-password"
              className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-accent-mint"
              onChange={(event) => setPassword(event.target.value)}
            />
            <div className="mt-5 flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <label className="block text-xs uppercase tracking-widest text-text-muted" htmlFor="coding-agent-code">
                  {t("codeLabel")}
                </label>
                <input
                  id="coding-agent-code"
                  value={code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={creating}
                  data-testid="coding-agent-code"
                  className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-accent-mint"
                  onChange={(event) => setCode(event.target.value)}
                />
              </div>
              <button
                type="button"
                disabled={sendingCode}
                data-testid="coding-agent-request-code"
                className="inline-flex h-9 items-center text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-50"
                onClick={() => void sendCode()}
              >
                {sendingCode ? t("sendingCode") : t("requestCode")}
              </button>
            </div>
            {codeSent ? (
              <p className="mt-3 text-sm text-text-secondary" data-testid="coding-agent-code-sent">
                {t("codeSent")}
              </p>
            ) : null}
            {secret ? (
              <div className="mt-5">
                <p className="text-sm text-text-primary" data-testid="coding-agent-secret-once">
                  {t("secretOnce")}
                </p>
                <p
                  className="mt-2 break-all rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm text-text-primary"
                  data-testid="coding-agent-secret"
                >
                  {secret}
                </p>
              </div>
            ) : null}
            {error ? (
              <p className="mt-3 text-sm text-warning" role="alert" data-testid="coding-agent-error">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={creating}
              data-testid="coding-agent-create"
              className="mt-4 inline-flex h-9 items-center rounded-md bg-accent px-4 text-xs font-medium text-white disabled:opacity-50"
            >
              {creating ? t("creating") : t("create")}
            </button>
          </form>

          <section className="mt-10" aria-label={t("live")}>
            <h2 className="text-sm font-medium text-text-primary">{t("live")}</h2>
            {credentials.length === 0 ? (
              <p className="mt-3 text-sm text-text-secondary" data-testid="coding-agent-empty">
                {t("empty")}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-border border-y border-border" data-testid="coding-agent-list">
                {credentials.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-4 py-3" data-testid="coding-agent-credential">
                    <span className="text-sm text-text-primary">{row.name}</span>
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
        </>
      ) : null}
    </main>
  );
}
