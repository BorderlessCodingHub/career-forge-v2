"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { PageHeading } from "@/components/studio";
import {
  allowCodingAgentAuthorization,
  leaveCodingAgentAuthorization,
  loadCodingAgentAuthorization,
  refuseCodingAgentAuthorization,
} from "@/lib/api-client";
import type { CodingAgentConnectVisit } from "@/types/contracts";
import { loadEmailIdentitySession } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "unavailable" | "ready" | "allowing" | "refusing" | "leaving" | "ended";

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
  const status = httpStatus(error);
  return status === 400 || status === 404 || status === 410;
}

export function CodingAgentConnectPage() {
  const t = useTranslations("codingAgent.connect");
  const [phase, setPhase] = useState<Phase>("loading");
  const [visit, setVisit] = useState<CodingAgentConnectVisit | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const search = window.location.search;
      const externalId = await loadEmailIdentitySession().catch(() => null);
      if (!externalId) {
        if (cancelled) return;
        setVisit(null);
        setPhase("signed-out");
        return;
      }
      if (!search) {
        if (cancelled) return;
        setPhase("unavailable");
        return;
      }
      try {
        const row = await loadCodingAgentAuthorization(search);
        if (cancelled) return;
        setVisit(row);
        setPhase((current) =>
          current === "allowing" || current === "refusing" || current === "leaving" || current === "ended"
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
  }, []);

  async function allow() {
    if (!visit) return;
    setPhase("allowing");
    setError(null);
    try {
      const allowed = await allowCodingAgentAuthorization(visit.id);
      window.location.assign(allowed.redirect_to);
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
    if (!visit) return;
    setPhase("refusing");
    setError(null);
    try {
      await refuseCodingAgentAuthorization(visit.id);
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
    if (!visit) return;
    setPhase("leaving");
    setError(null);
    try {
      await leaveCodingAgentAuthorization(visit.id);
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
    <main className="studio-page" data-width="text" data-testid="coding-agent-connect">
      <PageHeading className="mb-0" title={visit?.name ?? t("title")} />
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
      {(phase === "ready" || phase === "allowing" || phase === "refusing" || phase === "leaving") &&
      visit ? (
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
              <li>{t("actTeach")}</li>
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
              disabled={phase !== "ready"}
              data-testid="coding-agent-connect-allow"
              className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-xs font-medium text-white disabled:opacity-50"
              onClick={() => void allow()}
            >
              {phase === "allowing" ? t("allowing") : t("allow")}
            </button>
            <button
              type="button"
              disabled={phase !== "ready"}
              data-testid="coding-agent-connect-refuse"
              className="inline-flex h-9 items-center rounded-md border border-border px-4 text-xs font-medium text-text-primary disabled:opacity-50"
              onClick={() => void refuse()}
            >
              {t("refuse")}
            </button>
            <button
              type="button"
              disabled={phase !== "ready"}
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
