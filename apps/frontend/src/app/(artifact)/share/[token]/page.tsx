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
  const [roadmap, setRoadmap] = useState<SharedRoadmap | null>(null);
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
