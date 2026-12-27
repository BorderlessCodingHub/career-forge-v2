"use client";

import { ArrowRight, BookOpen, Check, CheckCheck, Layers, Terminal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { AccountScreen, Panel, Row } from "@/components/account/parts";
import { Button } from "@/components/ui";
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

  const open =
    visit && (phase === "ready" || phase === "allowing" || phase === "refusing" || phase === "leaving");
  const acts = [
    { icon: Layers, text: t("actList") },
    { icon: BookOpen, text: t("actRead") },
    { icon: CheckCheck, text: t("actMark") },
    { icon: Terminal, text: t("actTeach") },
  ];

  return (
    <AccountScreen
      back={{ href: "/coding-agent", label: t("agents") }}
      title={visit ? t("allowName", { name: visit.name }) : t("title")}
      lead={t("lead")}
      data-testid="coding-agent-connect"
    >
      {phase === "loading" ? <p role="status">{t("loading")}</p> : null}
      {phase === "signed-out" ? (
        <p data-testid="coding-agent-connect-signed-out">{t("signedOut")}</p>
      ) : null}
      {phase === "unavailable" ? <p>{t("unavailable")}</p> : null}
      {phase === "ended" ? (
        <div className="ac-stack" data-testid="coding-agent-connect-ended">
          <p className="text-text-primary">{t("nothingGranted")}</p>
          <p>{t("startAgain")}</p>
        </div>
      ) : null}
      {open ? (
        <div className="ac-grid">
          <Panel title={t("actsLabel")}>
            <ul data-testid="coding-agent-connect-acts">
              {acts.map((act) => (
                <li key={act.text}>
                  <Row icon={act.icon} label={act.text} />
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={t("connection")}>
            <div className="ac-terminal" aria-hidden>
              <Terminal className="h-6 w-6" />
              <strong>{visit.name}</strong>
              <ArrowRight className="h-4 w-4" />
              <strong>{t("studio")}</strong>
            </div>
            <p className="text-text-primary" data-testid="coding-agent-connect-email">
              {visit.email}
            </p>
            {visit.adding_another ? (
              <p className="text-text-primary" data-testid="coding-agent-connect-adding-another">
                {t("addingAnother", { name: visit.name })}
              </p>
            ) : null}
            <p className="ac-detail">{t("limits")}</p>
            {error ? (
              <p className="text-warning" role="alert">
                {error}
              </p>
            ) : null}
            <div className="ac-actions">
              <Button
                type="button"
                disabled={phase !== "ready"}
                data-testid="coding-agent-connect-allow"
                onClick={() => void allow()}
              >
                {phase === "allowing" ? t("allowing") : t("allow")}
                <Check className="h-[17px] w-[17px]" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={phase !== "ready"}
                data-testid="coding-agent-connect-refuse"
                onClick={() => void refuse()}
              >
                {t("refuse")}
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={phase !== "ready"}
                data-testid="coding-agent-connect-leave"
                onClick={() => void leave()}
              >
                {t("leave")}
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}
    </AccountScreen>
  );
}
