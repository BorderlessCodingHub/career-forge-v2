"use client";

import { ArrowRight, ListChecks, MessageSquare, Target, Terminal, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";

import { BackLink, SplitPage } from "@/components/studio";
import { getStudyDesk, listStudyEvidence } from "@/lib/api-client";
import { mapPath, nodePath } from "@/lib/study-path";
import type { StudyDesk } from "@/types/contracts";

export type AssessmentMode = "practice" | "interview" | "challenge";

export const MODE_ICONS: Record<AssessmentMode, LucideIcon> = {
  practice: ListChecks,
  interview: MessageSquare,
  challenge: Terminal,
};

const MODES: AssessmentMode[] = ["practice", "interview", "challenge"];

/** Work to show asks for the challenge, finished study for the interview. Before that, practice. */
function suggest(desk: StudyDesk, evidence: number): AssessmentMode {
  if (evidence > 0) return "challenge";
  const { checklist_total: total, checklist_completed: done } = desk.node;
  return total > 0 && done >= total ? "interview" : "practice";
}

/** Says what each attempt is for, and whether it counts, before it starts. */
export function AssessmentChooser({
  nodeId,
  roadmapId = null,
}: {
  nodeId: string;
  roadmapId?: string | null;
}) {
  const t = useTranslations("assess");
  const tStudy = useTranslations("study");
  const [desk, setDesk] = useState<StudyDesk | null>(null);
  const [suggested, setSuggested] = useState<AssessmentMode | null>(null);

  // An extra. She can choose without it.
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      getStudyDesk(nodeId, roadmapId),
      listStudyEvidence(nodeId, roadmapId)
        .then((list) => list.evidence.length)
        .catch(() => 0),
    ])
      .then(([next, evidence]) => {
        if (cancelled) return;
        setDesk(next);
        setSuggested(suggest(next, evidence));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [nodeId, roadmapId]);

  const node = desk?.node;
  const open = desk?.paused_by;
  const pending =
    open?.node_id === nodeId && (open.roadmap_id ?? null) === (desk?.roadmap_id ?? null)
      ? open.modality
      : null;
  const pick = pending ?? suggested;
  const locked = node?.status === "bloqueado";
  const elsewhere = roadmapId !== null && desk?.active === false;

  return (
    <SplitPage
      className="va-wrap"
      data-screen="assessment-chooser"
      back={
        locked ? (
          <BackLink href={mapPath(nodeId, elsewhere)}>
            {elsewhere ? tStudy("backToTrails") : t("backToMap")}
          </BackLink>
        ) : (
          <BackLink href={nodePath("/study", nodeId, roadmapId)}>{t("backToStudy")}</BackLink>
        )
      }
      eyebrow={node?.title}
      title={t("chooseTitle")}
      lead={t(locked ? "chooseEarly" : "chooseLead")}
      aside={
        <div className="va-call">
          <Target className="h-6 w-6" aria-hidden />
          <div>
            <b>{t("cutoffTitle")}</b>
            <p className="va-note">{t("cutoffNote")}</p>
            <p className="va-note">{t("aloneNote")}</p>
          </div>
        </div>
      }
    >
      <ul className="va-choices">
        {MODES.map((mode) => {
          const Icon = MODE_ICONS[mode];
          const tag =
            mode === pending ? "resume" : mode === pick ? "suggested" : null;
          return (
            <li key={mode}>
              <Link
                href={nodePath("/validate", nodeId, roadmapId, { mode })}
                className={`st-panel va-mode ${mode === pick ? "va-pick" : ""}`}
                data-testid={`assessment-${mode}`}
              >
                <span>
                  <Icon className="h-[23px] w-[23px]" aria-hidden />
                </span>
                <span>
                  <span className="studio-tag block">{tag ? t(tag) : t(`${mode}.effect`)}</span>
                  <strong>{t(`${mode}.name`)}</strong>
                  <span className="va-note block text-text-secondary">
                    {t(`${mode}.purpose`)}
                    {tag ? ` ${t(`${mode}.effect`)}` : null}
                  </span>
                </span>
                <ArrowRight className="h-5 w-5" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </SplitPage>
  );
}
