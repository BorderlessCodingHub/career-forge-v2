"use client";

import { ArrowUpRight, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui";
import type { TrailProgress } from "@/lib/trail-progress";

function Meter({ label, value, max, fill, end }: {
  label: string;
  value: number;
  max: number;
  fill: string;
  end?: ReactNode;
}) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm text-text-secondary">
        <span>{label}</span>
        {end}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="mt-3 h-[5px] overflow-hidden rounded-full bg-border"
      >
        <div className={`h-full ${fill}`} style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

const two = (value: number) => String(value).padStart(2, "0");

/** Mastery and study side by side. Only an official assessment moves the first one. */
export function TrailProgressPanel({ progress }: { progress: TrailProgress }) {
  const t = useTranslations("home");
  return (
    <section
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-6 lg:p-8"
      data-testid="trail-progress"
    >
      <h2 className="text-xs uppercase tracking-[0.075em] text-text-secondary">{t("progress")}</h2>
      <p className="flex items-center justify-between text-5xl font-extrabold tabular-nums tracking-tight text-text-primary">
        <span>
          {two(progress.validated)}
          <span className="text-2xl text-text-secondary">/{two(progress.skills)}</span>
        </span>
        <CircleCheck className="h-6 w-6 text-success" aria-hidden />
      </p>
      <Meter
        label={t("validated")}
        value={progress.validated}
        max={progress.skills}
        fill="bg-[linear-gradient(90deg,var(--accent),var(--accent-mint))]"
      />
      {progress.studyPct !== null && (
        <Meter
          label={t("studied")}
          value={progress.studyPct}
          max={100}
          fill="bg-accent-ink"
          end={<strong className="text-text-primary">{progress.studyPct}%</strong>}
        />
      )}
      <ButtonLink href="/report" variant="ghost" className="mt-auto">
        {t("seeReport")}
        <ArrowUpRight className="h-4 w-4 text-accent-ink" aria-hidden />
      </ButtonLink>
    </section>
  );
}
