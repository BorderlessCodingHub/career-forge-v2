"use client";

import { ArrowRight, CircleCheck, RefreshCw, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { SplitPage } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import type { PlanUpdateResponse, ValidationResponse } from "@/types/contracts";

import type { AssessmentMode } from "./AssessmentChooser";
import { CriteriaList } from "./CriteriaList";
import { ScoreRing } from "./ScoreRing";

type ValidationResultProps = {
  nodeTitle: string;
  /** The mock interview records nothing. The other two are official. */
  mode: AssessmentMode;
  result: ValidationResponse;
  threshold: number;
  masteryScore: number;
  reviewRecommended: boolean;
  trailHref: string;
  /** This Roadmap is not the active one, so the map would show another. */
  elsewhere: boolean;
  studyHref: string;
  chooserHref: string;
  planUpdate?: PlanUpdateResponse | null;
  onRetry: () => void;
  /** Opens the assistants, which are back now that the attempt is over. */
  help?: ReactNode;
};

function Points({ items, title, good }: { items: string[]; title: string; good: boolean }) {
  if (items.length === 0) return null;
  const Icon = good ? CircleCheck : Target;
  return (
    <div className={`va-check ${good ? "va-ok" : "va-miss"}`}>
      <Icon className="h-[19px] w-[19px]" aria-hidden />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <b>{title}</b>
        {items.map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>
    </div>
  );
}

export function ValidationResult({
  nodeTitle,
  mode,
  result,
  threshold,
  masteryScore,
  reviewRecommended,
  trailHref,
  elsewhere,
  studyHref,
  chooserHref,
  planUpdate,
  onRetry,
  help,
}: ValidationResultProps) {
  const t = useTranslations("assess");
  const tStudy = useTranslations("study");
  const official = mode !== "practice";
  const passed = result.status === "aprovado";
  const criteria = result.criteria ?? [];

  let title = t("practiceDone");
  let body = t("practiceBody");
  if (official) {
    title = passed ? t("passed") : t("review");
    body = passed ? t("passedBody", { threshold }) : t("reviewBody", { threshold });
    if (reviewRecommended) body = t("reviewAfterMastery", { mastery: masteryScore });
  }

  let main = { href: chooserHref, label: t("validateNow"), testId: "result-validate" };
  if (official && passed) {
    main = elsewhere
      ? { href: trailHref, label: tStudy("backToTrails"), testId: "result-map" }
      : { href: "/roadmap", label: t("seeMap"), testId: "result-map" };
  } else if (official && planUpdate && !elsewhere) {
    main = { href: "/roadmap?adaptive=1", label: t("seeAdapted"), testId: "view-adaptive-roadmap" };
  } else if (official) main = { href: studyHref, label: t("reviewStudy"), testId: "result-study" };

  return (
    <SplitPage
      className="va-wrap va-results is-long"
      data-screen="validation-result"
      eyebrow={`${t(`${mode}.name`)} / ${nodeTitle}`}
      title={title}
      lead={<span data-testid="result-meaning">{body}</span>}
      aside={
        <div className="st-row mt-7">
          <ButtonLink href={main.href} data-testid={main.testId}>
            {main.label}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </ButtonLink>
          <Button variant="ghost" onClick={onRetry}>
            {official ? t("retry") : t("practiceAgain")}
            <RefreshCw className="h-4 w-4" aria-hidden />
          </Button>
          {help}
          {official && passed ? null : (
            <ButtonLink
              href={official || elsewhere ? trailHref : `${trailHref}&from=practice`}
              variant="quiet"
            >
              {elsewhere ? tStudy("backToTrails") : t("backToTrail")}
            </ButtonLink>
          )}
        </div>
      }
    >
      <div className="st-panel st-stack">
        <div className="va-score">
          <ScoreRing
            score={result.score}
            caption={t("outOf")}
            tone={!official ? "accent-ink" : passed ? "accent-mint" : "danger"}
          />
          <div>
            <p className="studio-tag">{t(official ? "officialTag" : "practiceTag")}</p>
            <h2>
              {criteria.length > 0
                ? t("criteriaMet", {
                    met: criteria.filter((item) => item.score >= threshold).length,
                    total: criteria.length,
                  })
                : t("resultLabel")}
            </h2>
            <p className="va-note">
              {!official
                ? t("practice.effect")
                : criteria.length > 0
                  ? t("criteriaNote", { count: criteria.length, threshold })
                  : t("cutoff", { threshold })}
            </p>
          </div>
        </div>

        {criteria.length > 0 && (
          <section aria-label={t("criteriaTitle")} data-testid="result-criteria">
            <CriteriaList criteria={criteria} threshold={threshold} />
          </section>
        )}
        <Points items={result.strengths} title={t("youGot")} good />
        <Points items={result.gaps} title={t("needsWork")} good={false} />
        {result.next_action && (
          <div className="va-check va-current">
            <ArrowRight className="h-[19px] w-[19px]" aria-hidden />
            <div>
              <b>{t("nextStep")}</b>
              <p>{result.next_action}</p>
            </div>
          </div>
        )}
        {result.mentor_summary && (
          <details className="va-file">
            <summary>{t("mentorSummary")}</summary>
            <p>{result.mentor_summary}</p>
          </details>
        )}
      </div>
    </SplitPage>
  );
}
