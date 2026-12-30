"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { MentorReportView } from "@/components/mentor-report/MentorReportView";
import { getMentorReport, getRoadmap, listStudyEvidence } from "@/lib/api-client";
import { getUserId } from "@/lib/user-session";
import type { MentorReportResponse, RoadmapResponse, StudyEvidence } from "@/types/contracts";

export function MentorReportContent() {
  const t = useTranslations("report");
  const [report, setReport] = useState<MentorReportResponse | null>(null);
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [evidence, setEvidence] = useState<StudyEvidence[] | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadEvidence = useCallback(async () => {
    setEvidence(null);
    setEvidence(await listStudyEvidence(null).then((next) => next.evidence, () => "failed" as const));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getMentorReport(getUserId());
        if (!cancelled) setReport(data);
      } catch {
        if (!cancelled) setError(t("loadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    void loadEvidence();
    // An extra. The report stands without it.
    void getRoadmap()
      .then((next) => !cancelled && setRoadmap(next))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [loadEvidence, t]);

  if (loading || !report) {
    return (
      <main className="studio-page">
        <p role={loading ? "status" : "alert"} className={loading ? "" : "text-danger"}>
          {loading ? t("loading") : (error ?? t("unavailable"))}
        </p>
      </main>
    );
  }

  return (
    <MentorReportView
      report={report}
      roadmap={roadmap}
      evidence={evidence}
      onRetry={() => void loadEvidence()}
    />
  );
}
