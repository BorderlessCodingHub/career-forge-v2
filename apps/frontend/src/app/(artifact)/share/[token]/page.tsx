"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { SharedRoadmapNodes } from "@/components/share/SharedRoadmapNodes";
import { fetchSharedForge } from "@/lib/api-client";
import type { RoadmapResponse } from "@/types/contracts";

export default function ShareForgePage() {
  const t = useTranslations("sharePrivacy");
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchSharedForge(token);
        if (!cancelled) setRoadmap(data);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main
      className="min-h-screen grid-dots px-4 py-10"
      data-screen="share-readonly"
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <p className="text-sm text-text-secondary">{t("readOnly")}</p>
          <h1 className="mt-1 text-3xl font-semibold text-text-primary">
            {roadmap?.track.title ?? t("untitled")}
          </h1>
          <p className="mt-2 text-text-secondary">
            {t("readOnlyLead")}
          </p>
        </div>

        {loading ? <p className="text-text-secondary">{t("loading")}</p> : null}
        {failed ? (
          <p className="text-sm text-red-400" data-testid="share-error">
            {t("unavailable")}
          </p>
        ) : null}

        {roadmap ? (
          <SharedRoadmapNodes nodes={roadmap.nodes} />
        ) : null}

        <Link href="/" className="inline-block text-sm text-accent">
          {t("home")}
        </Link>
      </div>
    </main>
  );
}
