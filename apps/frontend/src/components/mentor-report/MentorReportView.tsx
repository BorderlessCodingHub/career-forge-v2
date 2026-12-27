"use client";

import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui";
import { CriteriaList } from "@/components/validation/CriteriaList";
import { trackMessageKey } from "@/lib/goal-copy";
import type {
  MentorReportResponse,
  MentorReportSkill,
  MentorReportValidationEntry,
} from "@/types/contracts";

import {
  formatLegacyMentorSummary,
  formatGoalForDisplay,
  formatNodeTitleForDisplay,
  hasStructuredEvidence,
} from "./format-node-title";

type MentorReportViewProps = {
  report: MentorReportResponse;
};

function EvidenceBulletList({
  items,
  tone,
}: {
  items: string[];
  tone: "success" | "warning";
}) {
  const toneClass = tone === "success" ? "text-success" : "text-warning";

  return (
    <ul className="mt-2 space-y-2 text-sm text-text-secondary">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span className={toneClass}>•</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function MentorSummaryBlock({ entry }: { entry: MentorReportValidationEntry }) {
  const t = useTranslations("report");
  const structured = hasStructuredEvidence(entry);

  if (structured) {
    return (
      <div className="mt-5 rounded-md border border-border bg-surface p-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-text-muted">
          {t("mentorSummary")}
        </p>

        {entry.gaps.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-warning">
              {t("mainGaps")}
            </p>
            <EvidenceBulletList items={entry.gaps} tone="warning" />
          </div>
        )}

        {entry.strengths.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-success">
              {t("positiveEvidence")}
            </p>
            <EvidenceBulletList items={entry.strengths} tone="success" />
          </div>
        )}

        {entry.recommended_intervention.trim() && (
          <div className="mt-4 rounded-md border border-accent/30 bg-accent/10 p-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">
              {t("nextStep")}
            </p>
            <p className="mt-2 text-sm text-text-secondary">
              {entry.recommended_intervention}
            </p>
          </div>
        )}
      </div>
    );
  }

  if (!entry.mentor_summary.trim()) return null;

  const legacyLines = formatLegacyMentorSummary(entry.mentor_summary);
  return (
    <div className="mt-5 rounded-md border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-text-muted">
        {t("mentorSummary")}
      </p>
      <div className="mt-2 space-y-2 text-sm text-text-secondary">
        {legacyLines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  );
}

function ValidationCard({ entry }: { entry: MentorReportValidationEntry }) {
  const t = useTranslations("report");
  const format = useFormatter();
  const passed = entry.status === "aprovado";
  const criteria = entry.criteria ?? [];
  const displayTitle = formatNodeTitleForDisplay(entry.node_title, entry.node_id);

  return (
    <article
      className="rounded-md border border-border bg-surface-elevated p-5"
      data-testid={`mentor-report-entry-${entry.node_id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-text-muted">{t("topic")}</p>
          <h3 className="text-lg font-semibold text-text-primary">{displayTitle}</h3>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-text-primary">{entry.score}/100</p>
          <span
            className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-widest ${
              passed ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
            }`}
          >
            {passed ? t("passed") : t("needsReview")}
          </span>
        </div>
      </div>
      <p className="mt-2 text-xs text-text-muted">
        {entry.modality ? t(`modality.${entry.modality}`) : t("modality.unknown")}
        {entry.validated_at && (
          <>
            {" · "}
            <time dateTime={entry.validated_at}>
              {format.dateTime(new Date(entry.validated_at), { dateStyle: "medium" })}
            </time>
          </>
        )}
      </p>

      {criteria.length > 0 && (
        <div className="mt-5" data-testid="report-criteria">
          <h4 className="text-sm font-semibold text-text-primary">{t("criteria")}</h4>
          <CriteriaList criteria={criteria} />
        </div>
      )}

      <MentorSummaryBlock entry={entry} />
    </article>
  );
}

/** Study and mastery in separate columns: finishing activities proves nothing. */
function SkillsTable({ skills }: { skills: MentorReportSkill[] }) {
  const t = useTranslations("report");
  return (
    <section className="mb-8" data-testid="report-skills">
      <h2 className="text-lg font-semibold text-text-primary">{t("skillsTitle")}</h2>
      <p className="mt-1 text-sm text-text-secondary">{t("skillsLead")}</p>
      <ul className="mt-4 divide-y divide-border rounded-md border border-border">
        {skills.map((skill) => (
          <li key={skill.node_id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-3 sm:gap-4">
            <span className="break-words font-medium text-text-primary">
              {formatNodeTitleForDisplay(skill.node_title, skill.node_id)}
            </span>
            <span className="text-text-secondary">
              {t("activities", {
                completed: skill.activities_completed,
                total: skill.activities_total,
              })}
            </span>
            <span className={skill.validated ? "text-success" : "text-text-muted"}>
              {skill.review_recommended
                ? t("masteryReview", { score: skill.mastery_score })
                : skill.validated
                  ? t("masteryValidated", { score: skill.mastery_score })
                  : t("masteryPending")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PreviousHistory({ report }: MentorReportViewProps) {
  const t = useTranslations("report");
  const attempts = report.previous_history ?? [];
  const study = report.previous_study ?? [];
  const gaps = report.previous_gaps ?? [];
  if (attempts.length + study.length + gaps.length === 0) return null;
  return (
    <section className="mt-10" data-testid="report-previous-history">
      <h2 className="text-lg font-semibold text-text-primary">{t("previousTitle")}</h2>
      <p className="mt-1 text-sm text-text-secondary">{t("previousLead")}</p>
      {gaps.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm text-text-secondary">
          {gaps.map((gap) => (
            <li key={`${gap.node_id}-${gap.concept}`}>
              {t("previousGap", {
                skill: formatNodeTitleForDisplay(gap.node_title, gap.node_id),
                concept: gap.concept,
              })}
            </li>
          ))}
        </ul>
      )}
      {study.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm text-text-secondary">
          {study.map((item) => (
            <li key={item.node_id}>
              {t("previousStudy", {
                skill: formatNodeTitleForDisplay(item.node_title, item.node_id),
                count: item.completed_items,
              })}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 space-y-5">
        {attempts.map((entry, index) => (
          <ValidationCard key={entry.attempt_id ?? index} entry={entry} />
        ))}
      </div>
    </section>
  );
}

export function MentorReportView({ report }: MentorReportViewProps) {
  const t = useTranslations("report");
  const tGoal = useTranslations("goal");
  const goalKey = trackMessageKey(report.goal);
  const goalLabel = goalKey ? tGoal(goalKey) : formatGoalForDisplay(report.goal);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10" data-screen="mentor-report" data-testid="mentor-report">
      <div className="mb-8 rounded-md border border-border bg-surface px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">
          {t("eyebrow")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-text-primary">
          {t("title")}
        </h1>
        <p className="mt-2 text-sm text-text-secondary">{t("lead")}</p>
      </div>

      <div className="mb-8 grid gap-4 rounded-md border border-border bg-surface-elevated p-5 sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-widest text-text-muted">{t("learner")}</p>
          <p className="mt-1 text-lg font-medium text-text-primary">{report.display_name}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-text-muted">{t("goal")}</p>
          <p className="mt-1 text-lg font-medium text-text-primary">{goalLabel}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-text-muted">{t("trail")}</p>
          <p className="mt-1 text-sm text-text-secondary">{report.track_title}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-text-muted">{t("profile")}</p>
          <p className="mt-1 text-sm text-text-secondary">{report.profile_label}</p>
        </div>
      </div>

      {report.learner_gaps.length > 0 && (
        <div className="mb-8 rounded-md border border-warning/30 bg-warning/5 p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-warning">
            {t("diagnosisGaps")}
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {report.learner_gaps.map((gap) => (
              <li
                key={gap}
                className="rounded-full border border-warning/40 bg-bg px-3 py-1 text-sm text-text-secondary"
              >
                {gap}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(report.skills ?? []).length > 0 && <SkillsTable skills={report.skills ?? []} />}

      <h2 className="mb-4 text-lg font-semibold text-text-primary">{t("attemptsTitle")}</h2>
      {report.validations.length === 0 ? (
        <div className="rounded-md border border-dashed border-border bg-surface p-8 text-center">
          <p className="text-sm text-text-muted">
            {t("empty")}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {report.validations.map((entry, index) => (
            <ValidationCard key={entry.attempt_id ?? index} entry={entry} />
          ))}
        </div>
      )}

      <PreviousHistory report={report} />

      <div className="mt-8">
        <Link href="/roadmap">
          <Button variant="ghost">{t("backToTrail")}</Button>
        </Link>
      </div>
    </div>
  );
}
