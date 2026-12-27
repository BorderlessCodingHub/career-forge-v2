"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { ClipboardCheck, Dumbbell, Wrench, type LucideIcon } from "lucide-react";

export type AssessmentMode = "practice" | "interview" | "challenge";

export const MODE_ICONS: Record<AssessmentMode, LucideIcon> = {
  practice: Dumbbell,
  interview: ClipboardCheck,
  challenge: Wrench,
};

const MODES: AssessmentMode[] = ["practice", "interview", "challenge"];

type AssessmentChooserProps = {
  hrefFor: (mode: AssessmentMode) => string;
  backHref: string;
};

/** Says what each attempt is for, and whether it counts, before it starts. */
export function AssessmentChooser({ hrefFor, backHref }: AssessmentChooserProps) {
  const t = useTranslations("assess");
  return (
    <div className="mx-auto max-w-4xl px-4 py-10" data-screen="assessment-chooser">
      <h1 className="text-3xl font-semibold text-text-primary">{t("chooseTitle")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-secondary">{t("chooseLead")}</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-3">
        {MODES.map((mode) => {
          const Icon = MODE_ICONS[mode];
          return (
          <li key={mode} className="flex">
            <Link
              href={hrefFor(mode)}
              className="flex w-full flex-col rounded-md border border-border bg-surface-elevated p-5 transition hover:border-accent focus-visible:border-accent"
              data-testid={`assessment-${mode}`}
            >
              <Icon className="h-5 w-5 text-accent" aria-hidden />
              <h2 className="mt-3 font-semibold text-text-primary">{t(`${mode}.name`)}</h2>
              <p className="mt-1 text-xs font-semibold text-accent-mint">{t(`${mode}.effect`)}</p>
              <p className="mt-3 text-sm text-text-secondary">{t(`${mode}.purpose`)}</p>
            </Link>
          </li>
          );
        })}
      </ul>
      <p className="mt-6 text-sm text-text-secondary">{t("cutoffNote")}</p>
      <Link href={backHref} className="mt-6 inline-block text-sm text-accent hover:underline">
        {t("backToTrail")}
      </Link>
    </div>
  );
}
