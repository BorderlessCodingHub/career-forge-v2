"use client";

import { ArrowUpRight, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { ProgressBar } from "@/components/studio";
import { ButtonLink } from "@/components/ui";
import type { TrailProgress } from "@/lib/trail-progress";

const two = (value: number) => String(value).padStart(2, "0");

/** Mastery and study side by side. Only an official assessment moves the first one. */
export function TrailProgressPanel({ progress }: { progress: TrailProgress }) {
  const t = useTranslations("home");
  return (
    <section className="st-panel st-stack st-numbers" data-testid="trail-progress">
      <h2 className="studio-tag">{t("progress")}</h2>
      <div className="st-between">
        <strong>
          {two(progress.validated)}
          <small> / {two(progress.skills)}</small>
        </strong>
        <CircleCheck className="h-7 w-7" aria-hidden />
      </div>
      <p>{t("validated")}</p>
      <ProgressBar value={progress.validated} max={progress.skills} label={t("validated")} />
      {progress.studyPct !== null ? (
        <>
          <div className="st-between">
            <p>{t("studied")}</p>
            <b>{progress.studyPct}%</b>
          </div>
          <ProgressBar value={progress.studyPct} max={100} label={t("studied")} />
        </>
      ) : null}
      <ButtonLink href="/report" variant="ghost">
        {t("seeReport")}
        <ArrowUpRight className="h-4 w-4" aria-hidden />
      </ButtonLink>
    </section>
  );
}
