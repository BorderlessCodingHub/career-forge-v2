"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { listLearnerAgentCredentials, revokeLearnerAgentCredential } from "@/lib/api-client";
import type { LearnerAgentCredentialSummary } from "@/types/contracts";
import { hasEmailIdentity } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "ready";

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
