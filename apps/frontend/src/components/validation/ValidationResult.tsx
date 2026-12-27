"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { BookOpenCheck } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui";
import type { PlanUpdateResponse, ValidationResponse } from "@/types/contracts";

import { CriteriaList } from "./CriteriaList";
import { ScoreRing } from "./ScoreRing";

type ValidationResultProps = {
  nodeTitle: string;
  result: ValidationResponse;
  /** False after a free mock interview: nothing was recorded. */
  official: boolean;
  threshold: number;
  masteryScore: number;
  reviewRecommended: boolean;
  practiceHref: string;
  planUpdate?: PlanUpdateResponse | null;
  onRetry: () => void;
  /** Opens the assistants, which are back now that the attempt is over. */
  help?: ReactNode;
};

export function ValidationResult({
  nodeTitle,
  result,
  official,
  threshold,
  masteryScore,
  reviewRecommended,
  practiceHref,
  planUpdate,
  onRetry,
  help,
}: ValidationResultProps) {
  const t = useTranslations("assess");
  const [accordionOpen, setAccordionOpen] = useState(false);
  const passed = result.status === "aprovado";
  const criteria = result.criteria ?? [];

  let badge = t("practiceDone");
  let body = t("practiceBody");
  if (official) {
    badge = passed ? t("passed") : t("review");
    body = passed ? t("passedBody", { threshold }) : t("reviewBody", { threshold });
    if (reviewRecommended) body = t("reviewAfterMastery", { mastery: masteryScore });
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10" data-screen="validation-result">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-surface px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent/20 text-accent-ink">
            <BookOpenCheck className="h-5 w-5" />
          </div>
          <p className="font-medium text-text-primary">{nodeTitle}</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <span>{t("resultLabel")}</span>
          <span className="h-2 w-2 rounded-full bg-success" />
          <span className="h-2 w-2 rounded-full bg-success" />
          <span className="h-2 w-2 rounded-full bg-success" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <div className="flex flex-col items-center gap-4 rounded-md border border-border bg-surface-elevated p-6">
          <ScoreRing score={result.score} status={result.status} />
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-widest ${
              !official
                ? "bg-accent/15 text-accent-ink"
                : passed
                  ? "bg-success/15 text-success"
                  : "bg-warning/15 text-warning"
            }`}
          >
            {badge}
          </span>
          <p className="text-center text-sm text-text-secondary" data-testid="result-meaning">
            {body}
          </p>
        </div>

        <div className="space-y-4">
          {criteria.length > 0 && (
            <section
              className="rounded-md border border-border bg-surface p-4"
              data-testid="result-criteria"
            >
              <h2 className="text-sm font-semibold text-text-primary">{t("criteriaTitle")}</h2>
              <p className="mt-1 text-xs text-text-muted">
                {t("criteriaNote", { count: criteria.length, threshold })}
              </p>
              <CriteriaList criteria={criteria} />
            </section>
          )}

          {result.strengths.length > 0 && (
            <div className="rounded-md border border-success/30 bg-success/5 p-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-success">
                {t("youGot")}
              </p>
              <ul className="mt-3 space-y-2 text-sm text-text-secondary">
                {result.strengths.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="text-success">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.gaps.length > 0 && (
            <div className="rounded-md border border-warning/30 bg-warning/5 p-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-warning">
                {t("needsWork")}
              </p>
              <ul className="mt-3 space-y-2 text-sm text-text-secondary">
                {result.gaps.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="text-warning">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-md border border-accent/30 bg-accent/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent-ink">
              {t("nextStep")}
            </p>
            <p className="mt-2 text-sm text-text-secondary">{result.next_action}</p>
          </div>

          <div className="rounded-md border border-border bg-surface">
            <button
              type="button"
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm text-text-secondary"
              onClick={() => setAccordionOpen((open) => !open)}
            >
              <span>{t("mentorSummary")}</span>
              <span>{accordionOpen ? "▴" : "▾"}</span>
            </button>
            {accordionOpen && (
              <p className="border-t border-border px-4 py-3 text-sm text-text-muted">
                {result.mentor_summary}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Link href={!official ? practiceHref : passed ? "/roadmap" : "/roadmap?adaptive=1"}>
          <Button variant="ghost">{t("backToTrail")}</Button>
        </Link>
        <div className="flex flex-wrap gap-2">
          {help}
          {!passed && planUpdate && (
            <Link href="/roadmap?adaptive=1">
              <Button data-testid="view-adaptive-roadmap">
                {t("seeAdapted")}
              </Button>
            </Link>
          )}
          <Button variant="ghost" onClick={onRetry}>
            {official ? t("retry") : t("practiceAgain")}
          </Button>
        </div>
      </div>
    </div>
  );
}
