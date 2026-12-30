"use client";

import { useTranslations } from "next-intl";

import { MappingDimensionList } from "@/components/diagnosis/MappingDimensionList";
import { NARROW, useMediaQuery } from "@/lib/hooks/useMediaQuery";
import type { DiagnosisChoice } from "@/lib/onboarding-session";
import { yearMessageKey } from "@/lib/years-xp";
import type { RubricDimensionKey, RubricMapItem } from "@/types/contracts";

type InterviewRecapProps = {
  intake: DiagnosisChoice;
  cvName?: string;
  streaming: boolean;
  streamPhaseLabel: string;
  mappingProgress: RubricMapItem[];
  activeKeys: Set<RubricDimensionKey>;
  analyzingKey: RubricDimensionKey | null;
};

/** What she already told us, and what the AI is mapping from it. */
export function InterviewRecap({
  intake,
  cvName,
  streaming,
  streamPhaseLabel,
  mappingProgress,
  activeKeys,
  analyzingKey,
}: InterviewRecapProps) {
  const t = useTranslations("diagnosis");
  const tGoal = useTranslations("goal");
  // On a phone the questions come first.
  const narrow = useMediaQuery(NARROW);
  const yearKey = yearMessageKey(intake.yearsXp);
  const facts = [
    yearKey ? tGoal(yearKey) : intake.yearsXp,
    intake.weeklyHours ? tGoal("hoursOption", { count: intake.weeklyHours }) : null,
    cvName,
  ].filter(Boolean);

  return (
    <div className="st-recap">
      <p className="text-text-primary">{intake.motivation}</p>
      <p className="mt-1 text-sm text-text-secondary [overflow-wrap:anywhere]">{facts.join(" · ")}</p>
      <details key={String(narrow)} open={!narrow} className="mt-5">
        <summary className="text-sm font-bold text-text-primary">{t("mapping")}</summary>
        {streaming ? (
          <p className="mt-2 text-sm text-accent-ink" role="status">
            {streamPhaseLabel}
          </p>
        ) : null}
        <MappingDimensionList
          items={mappingProgress}
          activeKeys={activeKeys}
          analyzingKey={analyzingKey}
          streaming={streaming}
        />
      </details>
    </div>
  );
}
