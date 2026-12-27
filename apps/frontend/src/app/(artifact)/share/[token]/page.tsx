"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { PageHeading } from "@/components/studio";
import { SharedCopy } from "@/components/share/SharedCopy";
import { fetchSharedForge } from "@/lib/api-client";
import { useTrailTitle } from "@/lib/trail-title";
import type { SharedRoadmap } from "@/types/contracts";

const CHECK_EVERY = 15000;
const RETRY_AFTER = 5000;

/** The server answered that this link is not valid. Anything else can be the connection. */
function isRefusal(error: unknown): boolean {
  const status = (error as { status?: number }).status ?? 0;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

export default function ShareForgePage() {
  const t = useTranslations("sharePrivacy");
  const trailTitle = useTrailTitle();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [copy, setCopy] = useState<{ token: string; data: SharedRoadmap } | null>(null);
  const roadmap = copy?.token === token ? copy.data : null;
  const [state, setState] = useState<"loading" | "ready" | "retrying" | "refused">("loading");

  useEffect(() => {
    if (!token) return;
    let version = 0;
    let timer: number | undefined;
    function hide() {
      version++;
      window.clearTimeout(timer);
      setCopy(null);
    }
    async function verify() {
      window.clearTimeout(timer);
      if (document.hidden) return hide();
      const request = ++version;
      try {
        const data = await fetchSharedForge(token);
        if (request !== version) return;
        setCopy({ token, data });
        setState("ready");
        timer = window.setTimeout(verify, CHECK_EVERY);
      } catch (error) {
        if (request !== version) return;
        // The copy leaves the screen either way: it may have been withdrawn.
        setCopy(null);
        if (isRefusal(error)) return setState("refused");
        setState("retrying");
        timer = window.setTimeout(verify, RETRY_AFTER);
      }
    }
    function disconnect() {
      hide();
      setState("retrying");
    }
    function refresh() {
      hide();
      void verify();
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("pagehide", hide);
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", refresh);
    return () => {
      version++;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", refresh);
    };
  }, [token]);

  return (
    <main
      className="studio-page"
      data-width="text"
      data-screen="share-readonly"
    >
      <div className="space-y-6">
        <PageHeading
          eyebrow={t("readOnly")}
          title={roadmap ? trailTitle(roadmap.track.title) : t("untitled")}
          lead={t("readOnlyLead")}
        />

        {state === "loading" || state === "retrying" ? (
          <p role="status" className="text-text-secondary">{t(state)}</p>
        ) : null}
        {state === "refused" ? (
          <p className="text-sm text-danger" data-testid="share-error">
            {t("unavailable")}
          </p>
        ) : null}

        {roadmap ? (
          <SharedCopy copy={roadmap} />
        ) : null}

        <Link href="/" className="inline-block text-sm text-accent-ink">
          {t("home")}
        </Link>
      </div>
    </main>
  );
}
