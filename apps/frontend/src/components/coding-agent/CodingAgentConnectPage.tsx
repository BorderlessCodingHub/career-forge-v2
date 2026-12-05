"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import {
  allowCodingAgentConnect,
  getCodingAgentConnect,
  leaveCodingAgentConnect,
  refuseCodingAgentConnect,
} from "@/lib/api-client";
import type { CodingAgentConnectAllowed, CodingAgentConnectVisit } from "@/types/contracts";
import { hasEmailIdentity } from "@/lib/user-session";

type Phase =
  | "loading"
  | "signed-out"
  | "unavailable"
  | "ready"
  | "allowing"
  | "refusing"
  | "leaving"
  | "confirmed"
  | "ended";

function httpStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) return null;
  const status = (error as { status: unknown }).status;
  return typeof status === "number" ? status : null;
}

function browserSessionEnded(error: unknown): boolean {
  const status = httpStatus(error);
  return status === 401 || status === 403;
}

function connectMustRestart(error: unknown): boolean {
  return httpStatus(error) === 410;
}

export function CodingAgentConnectPage({ visitId }: { visitId: string }) {
  const t = useTranslations("codingAgent.connect");
  const [phase, setPhase] = useState<Phase>("loading");
  const [visit, setVisit] = useState<CodingAgentConnectVisit | null>(null);
  const [confirmation, setConfirmation] = useState<CodingAgentConnectAllowed | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!hasEmailIdentity()) {
        if (cancelled) return;
        setVisit(null);
        setPhase("signed-out");
        return;
      }
      try {
        const row = await getCodingAgentConnect(visitId);
        if (cancelled) return;
        setVisit(row);
        setPhase((current) =>
          current === "confirmed" ||
          current === "allowing" ||
          current === "refusing" ||
          current === "leaving" ||
          current === "ended"
            ? current
            : "ready",
        );
      } catch (error) {
        if (cancelled) return;
        if (connectMustRestart(error)) {
          setPhase("ended");
          return;
        }
        if (browserSessionEnded(error)) {
          setVisit(null);
          setPhase("signed-out");
          return;
        }
        setPhase("unavailable");
      }
    }

    void load();
    window.addEventListener("focus", load);
    window.addEventListener("storage", load);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", load);
    };
  }, [visitId]);

  async function allow() {
    setPhase("allowing");
    setError(null);
    try {
      const allowed = await allowCodingAgentConnect(visitId);
      setConfirmation({ name: allowed.name, email: allowed.email });
      setPhase("confirmed");
    } catch (error) {
      if (connectMustRestart(error)) {
        setPhase("ended");
        return;
      }
      setPhase("ready");
      setError(t("failed"));
    }
  }

  async function refuse() {
    setPhase("refusing");
    setError(null);
    try {
      await refuseCodingAgentConnect(visitId);
      setPhase("ended");
    } catch (error) {
      if (connectMustRestart(error)) {
        setPhase("ended");
        return;
      }
      setPhase("ready");
      setError(t("failed"));
    }
  }

  async function leave() {
    setPhase("leaving");
    setError(null);
    try {
      await leaveCodingAgentConnect(visitId);
      setPhase("ended");
    } catch (error) {
      if (connectMustRestart(error)) {
        setPhase("ended");
        return;
      }
      setPhase("ready");
      setError(t("failed"));
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-6 py-10" data-testid="coding-agent-connect">
      <h1 className="text-2xl font-semibold text-text-primary">{visit?.name ?? t("title")}</h1>
      {phase === "signed-out" ? (
        <p className="mt-6 text-sm text-text-secondary" data-testid="coding-agent-connect-signed-out">
          {t("signedOut")}
        </p>
      ) : null}
      {phase === "unavailable" ? (
        <p className="mt-6 text-sm text-text-secondary">{t("unavailable")}</p>
      ) : null}
      {phase === "ended" ? (
        <div className="mt-6" data-testid="coding-agent-connect-ended">
          <p className="text-sm text-text-primary">{t("nothingGranted")}</p>
          <p className="mt-2 text-sm text-text-secondary">{t("startAgain")}</p>
        </div>
      ) : null}
      {phase === "confirmed" && confirmation ? (
        <div className="mt-6" data-testid="coding-agent-connect-confirmation">
          <p className="text-sm text-text-primary">
            {t("confirmed", { name: confirmation.name, email: confirmation.email })}
          </p>
          <p className="mt-2 text-sm text-text-secondary">{t("close")}</p>
        </div>
      ) : null}
      {(phase === "ready" || phase === "allowing") && visit ? (
        <>
          <p className="mt-3 text-sm text-text-primary" data-testid="coding-agent-connect-email">
            {visit.email}
          </p>
          {visit.adding_another ? (
            <p className="mt-3 text-sm text-text-primary" data-testid="coding-agent-connect-adding-another">
              {t("addingAnother", { name: visit.name })}
            </p>
          ) : null}
          <section className="mt-8" aria-label={t("actsLabel")}>
            <h2 className="text-sm font-medium text-text-primary">{t("actsLabel")}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-text-secondary" data-testid="coding-agent-connect-acts">
              <li>{t("actList")}</li>
              <li>{t("actRead")}</li>
              <li>{t("actMark")}</li>
            </ul>
          </section>
          {error ? (
            <p className="mt-3 text-sm text-warning" role="alert">
              {error}
            </p>
          ) : null}
          <div className="mt-6 flex items-center gap-4">
            <button
              type="button"
              disabled={phase === "allowing" || phase === "refusing" || phase === "leaving"}
              data-testid="coding-agent-connect-allow"
              className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-xs font-medium text-white disabled:opacity-50"
              onClick={() => void allow()}
            >
              {phase === "allowing" ? t("allowing") : t("allow")}
            </button>
            <button
              type="button"
              disabled={phase === "allowing" || phase === "refusing" || phase === "leaving"}
              data-testid="coding-agent-connect-refuse"
              className="inline-flex h-9 items-center rounded-md border border-border px-4 text-xs font-medium text-text-primary disabled:opacity-50"
              onClick={() => void refuse()}
            >
              {t("refuse")}
            </button>
            <button
              type="button"
              disabled={phase === "allowing" || phase === "refusing" || phase === "leaving"}
              data-testid="coding-agent-connect-leave"
              className="inline-flex h-9 items-center text-xs font-medium text-text-secondary disabled:opacity-50"
              onClick={() => void leave()}
            >
              {t("leave")}
            </button>
          </div>
        </>
      ) : null}
    </main>
  );
}
