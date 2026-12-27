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

export default function ShareForgePage() {
  const t = useTranslations("sharePrivacy");
  const trailTitle = useTrailTitle();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [copy, setCopy] = useState<{ token: string; data: SharedRoadmap } | null>(null);
  const roadmap = copy?.token === token ? copy.data : null;
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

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
        setFailed(false);
        timer = window.setTimeout(verify, 15000);
      } catch {
        if (request !== version) return;
        setCopy(null);
        setFailed(true);
      } finally {
        if (request === version) setLoading(false);
      }
    }
    function refresh() {
      hide();
      void verify();
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("pagehide", hide);
    window.addEventListener("offline", hide);
    window.addEventListener("online", refresh);
    return () => {
      version++;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("offline", hide);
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

        {loading ? <p className="text-text-secondary">{t("loading")}</p> : null}
        {failed ? (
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
