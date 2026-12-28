"use client";

import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  CircleCheck,
  Lock,
  MessageSquare,
  RefreshCw,
  Share2,
  Target,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import { PageHeading, ProgressBar } from "@/components/studio";
import { EvidenceBody } from "@/components/study/EvidenceBody";
import { Button, ButtonLink } from "@/components/ui";
import { CriteriaList } from "@/components/validation/CriteriaList";
import { evidenceName } from "@/lib/evidence-name";
import { trackMessageKey } from "@/lib/goal-copy";
import { nodePath } from "@/lib/study-path";
import { useTrailTitle } from "@/lib/trail-title";
import type {
  MentorReportResponse,
  MentorReportSkill,
  MentorReportValidationEntry,
  RoadmapResponse,
  StudyEvidence,
} from "@/types/contracts";

import {
  formatLegacyMentorSummary,
  formatGoalForDisplay,
  formatNodeTitleForDisplay,
  hasStructuredEvidence,
} from "./format-node-title";

type MentorReportViewProps = {
  report: MentorReportResponse;
  /** What the map knows: which skills are locked, and the recommended one. */
  roadmap?: RoadmapResponse | null;
  /** Null while it loads. */
  evidence?: StudyEvidence[] | "failed" | null;
  onRetry?: () => void;
};

const two = (value: number) => String(value).padStart(2, "0");

function Points({ title, items, good }: { title: string; items: string[]; good: boolean }) {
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

function Attempt({
  entry,
  threshold,
  title,
  open = false,
}: {
  entry: MentorReportValidationEntry;
  threshold: number;
  /** The skill, where the list around it does not say it. */
  title?: string;
  open?: boolean;
}) {
  const t = useTranslations("report");
  const format = useFormatter();
  const passed = entry.status === "aprovado";
  const legacy = hasStructuredEvidence(entry)
    ? []
    : formatLegacyMentorSummary(entry.mentor_summary);
  return (
    <details
      className="va-attempt"
      open={open}
      data-testid={`mentor-report-entry-${entry.node_id}`}
    >
      <summary>
        <b className="[overflow-wrap:anywhere]">
          {title ? `${title} · ` : null}
          {entry.modality ? t(`modality.${entry.modality}`) : t("modality.unknown")}
          {entry.validated_at && (
            <>
              {" · "}
              <time dateTime={entry.validated_at}>
                {format.dateTime(new Date(entry.validated_at), { dateStyle: "medium" })}
              </time>
            </>
          )}
        </b>
        <span className={passed ? "va-ok" : "va-miss"}>
          {entry.score}/100
          <span className="sr-only"> {t(passed ? "passed" : "needsReview")}</span>
        </span>
        <ChevronDown className="h-4 w-4" aria-hidden />
      </summary>
      {(entry.criteria ?? []).length > 0 && (
        <div data-testid="report-criteria">
          <CriteriaList criteria={entry.criteria ?? []} threshold={threshold} />
        </div>
      )}
      <Points title={t("positiveEvidence")} items={entry.strengths} good />
      <Points title={t("mainGaps")} items={entry.gaps} good={false} />
      {entry.recommended_intervention.trim() && (
        <div className="va-check va-current">
          <ArrowRight className="h-[19px] w-[19px]" aria-hidden />
          <div>
            <b>{t("nextStep")}</b>
            <p>{entry.recommended_intervention}</p>
          </div>
        </div>
      )}
      {legacy.map((line) => (
        <p key={line} className="va-note py-1">
          {line}
        </p>
      ))}
    </details>
  );
}

function Skill({
  skill,
  index,
  attempts,
  threshold,
  locked,
  open,
}: {
  skill: MentorReportSkill;
  index: number;
  attempts: MentorReportValidationEntry[];
  threshold: number;
  locked: boolean;
  open: boolean;
}) {
  const t = useTranslations("report");
  let state = { tone: "va-current", icon: ArrowUpRight, label: t("masteryPending") };
  if (skill.review_recommended) {
    state = {
      tone: "va-miss",
      icon: RefreshCw,
      label: t(skill.validated ? "masteryReview" : "needsReview"),
    };
  } else if (skill.validated) {
    state = { tone: "va-ok", icon: CircleCheck, label: t("masteryValidated") };
  } else if (locked) state = { tone: "", icon: Lock, label: t("locked") };
  const Icon = state.icon;
  const graded = skill.validated || attempts.length > 0;
  return (
    <details
      className={`va-skill ${state.tone}`}
      open={open}
      data-testid={`report-skill-${skill.node_id}`}
    >
      <summary>
        <span>{two(index + 1)}</span>
        <div className="min-w-0">
          <h3 className="[overflow-wrap:anywhere]">
            {formatNodeTitleForDisplay(skill.node_title, skill.node_id)}
          </h3>
          <small className="va-status">
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {state.label}
          </small>
        </div>
        <div className="va-items">
          <small>
            {t("activities", {
              completed: skill.activities_completed,
              total: skill.activities_total,
            })}
          </small>
          {skill.activities_total > 0 && (
            <ProgressBar
              value={skill.activities_completed}
              max={skill.activities_total}
              label={t("activitiesLabel")}
            />
          )}
        </div>
        <strong>
          {graded ? skill.mastery_score : "—"}
          <small> / 100</small>
        </strong>
        <ChevronDown className="h-[17px] w-[17px]" aria-hidden />
      </summary>
      <div className="va-detail">
        <p className="studio-tag">{t("attemptsTitle")}</p>
        {attempts.length === 0 ? (
          <p className="va-note">{t("noAttempts")}</p>
        ) : (
          attempts.map((entry, position) => (
            <Attempt
              key={entry.attempt_id ?? position}
              entry={entry}
              threshold={threshold}
              open={position === 0}
            />
          ))
        )}
        <div className="st-row">
          {locked ? null : (
            <ButtonLink href={nodePath("/study", skill.node_id)} variant="ghost">
              {t("study")}
              <BookOpen className="h-4 w-4" aria-hidden />
            </ButtonLink>
          )}
          <ButtonLink href={nodePath("/validate", skill.node_id)} variant="quiet">
            {t(skill.validated ? "validateAgain" : locked ? "validateEarly" : "validate")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </ButtonLink>
        </div>
      </div>
    </details>
  );
}

function PreviousHistory({ report, threshold }: { report: MentorReportResponse; threshold: number }) {
  const t = useTranslations("report");
  const attempts = report.previous_history ?? [];
  const study = report.previous_study ?? [];
  const gaps = report.previous_gaps ?? [];
  if (attempts.length + study.length + gaps.length === 0) return null;
  return (
    <section className="mt-12" data-testid="report-previous-history">
      <h2>{t("previousTitle")}</h2>
      <p className="mt-2">{t("previousLead")}</p>
      <div className="va-detail mt-4">
        {gaps.map((gap) => (
          <p key={`${gap.node_id}-${gap.concept}`} className="va-note">
            {t("previousGap", {
              skill: formatNodeTitleForDisplay(gap.node_title, gap.node_id),
              concept: gap.concept,
            })}
          </p>
        ))}
        {study.map((item) => (
          <p key={item.node_id} className="va-note">
            {t("previousStudy", {
              skill: formatNodeTitleForDisplay(item.node_title, item.node_id),
              count: item.completed_items,
            })}
          </p>
        ))}
        {attempts.map((entry, index) => (
          <Attempt
            key={entry.attempt_id ?? index}
            entry={entry}
            threshold={threshold}
            title={formatNodeTitleForDisplay(entry.node_title, entry.node_id)}
          />
        ))}
      </div>
    </section>
  );
}

export function MentorReportView({ report, roadmap = null, evidence = [], onRetry }: MentorReportViewProps) {
  const t = useTranslations("report");
  const format = useFormatter();
  const trailTitle = useTrailTitle();
  const tGoal = useTranslations("goal");
  const [assistant, setAssistant] = useState<AssistantRole | null>(null);
  const goalKey = trackMessageKey(report.goal);
  const goalLabel = goalKey ? tGoal(goalKey) : formatGoalForDisplay(report.goal);
  const title = trailTitle(report.track_title);
  const threshold = report.pass_threshold ?? 70;
  const skills = report.skills ?? [];

  // Newest first. An attempt without a date came before the ones that have it.
  const attempts = report.validations
    .map((entry, index) => ({ entry, index, at: Date.parse(entry.validated_at ?? "") || 0 }))
    .sort((a, b) => b.at - a.at || b.index - a.index)
    .map(({ entry }) => entry);
  const known = new Set(skills.map((skill) => skill.node_id));
  const others = attempts.filter((entry) => !known.has(entry.node_id));
  const firstPass = new Map<string, MentorReportValidationEntry>();
  for (const entry of attempts) if (entry.status === "aprovado") firstPass.set(entry.node_id, entry);
  const milestones = attempts.filter((entry) => firstPass.get(entry.node_id) === entry);

  const done = skills.reduce((sum, skill) => sum + skill.activities_completed, 0);
  const total = skills.reduce((sum, skill) => sum + skill.activities_total, 0);
  const stats = [
    [t("validatedLabel"), `${two(skills.filter((skill) => skill.validated).length)} / ${two(skills.length)}`],
    [t("activitiesLabel"), total > 0 ? `${Math.round((100 * done) / total)}%` : "—"],
    [t("attemptsLabel"), two(attempts.length)],
  ];

  const locked = new Set(
    roadmap?.nodes.filter((node) => node.status === "bloqueado").map((node) => node.node_id),
  );
  const next =
    skills.find((skill) => skill.review_recommended) ??
    skills.find((skill) => skill.node_id === roadmap?.recommendation?.node_id) ??
    skills.find((skill) => !skill.validated && !locked.has(skill.node_id));
  const gap = attempts.find((entry) => entry.node_id === next?.node_id)?.gaps[0];

  const profile = [
    [t("learner"), report.display_name],
    [t("goal"), goalLabel],
    [t("experience"), report.profile_label],
    [t("diagnosisGaps"), report.learner_gaps.join(", ")],
  ].filter(([, value]) => value);

  return (
    <main
      className="studio-page va-wrap va-report"
      data-screen="mentor-report"
      data-testid="mentor-report"
    >
      <PageHeading
        eyebrow={`${t("eyebrow")} / ${title}`}
        title={t("title")}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAssistant("mentor")}>
              {t("askMentor")}
              <MessageSquare className="h-4 w-4" aria-hidden />
            </Button>
            <ButtonLink href="/forges?share=active" variant="ghost">
              {t("share")}
              <Share2 className="h-4 w-4" aria-hidden />
            </ButtonLink>
          </>
        }
      />

      <dl className="st-meter">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>
              <small>{label}</small>
            </dt>
            <dd>
              <strong>{value}</strong>
            </dd>
          </div>
        ))}
      </dl>

      <div className="va-report-grid">
        <div>
          <div className="st-between">
            <h2>{t("skillsTitle")}</h2>
            <ButtonLink href="/roadmap" variant="quiet">
              {t("seeMap")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
          </div>
          <p className="va-note mb-4">{t("skillsLead")}</p>
          <div data-testid="report-skills">
            {skills.map((skill, index) => (
              <Skill
                key={skill.node_id}
                skill={skill}
                index={index}
                attempts={attempts.filter((entry) => entry.node_id === skill.node_id)}
                threshold={threshold}
                locked={locked.has(skill.node_id) && !skill.validated}
                open={skill.node_id === attempts[0]?.node_id}
              />
            ))}
          </div>
          {others.length > 0 && (
            <section className="mt-12" data-testid="report-other-attempts">
              <h2>{t("othersTitle")}</h2>
              <div className="va-detail mt-4">
                {others.map((entry, index) => (
                  <Attempt
                    key={entry.attempt_id ?? index}
                    entry={entry}
                    threshold={threshold}
                    title={formatNodeTitleForDisplay(entry.node_title, entry.node_id)}
                  />
                ))}
              </div>
            </section>
          )}
          <PreviousHistory report={report} threshold={threshold} />
        </div>

        <aside className="st-stack">
          <section
            className={`st-panel st-stack va-recommend ${next?.review_recommended ? "va-miss" : ""}`}
          >
            <p className="studio-tag">
              {t(next?.review_recommended ? "reviewTag" : next ? "nextStep" : "doneTag")}
            </p>
            <h2 className="[overflow-wrap:anywhere]">
              {next ? formatNodeTitleForDisplay(next.node_title, next.node_id) : t("allValidated")}
            </h2>
            {gap ? <p>{gap}</p> : null}
            {next ? (
              <ButtonLink href={nodePath("/study", next.node_id)}>
                {t(next.review_recommended ? "reviewSkill" : "keepStudying")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            ) : (
              <ButtonLink href="/forges">
                {t("exploreTrails")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            )}
          </section>

          <section className="va-list" data-testid="report-milestones">
            <h2>{t("milestones")}</h2>
            {milestones.length === 0 ? <p className="va-note">{t("noMilestones")}</p> : null}
            {milestones.map((entry) => (
              <div key={entry.node_id}>
                <CircleCheck className="h-[19px] w-[19px] shrink-0" aria-hidden />
                <div className="min-w-0">
                  <strong>{formatNodeTitleForDisplay(entry.node_title, entry.node_id)}</strong>
                  <small>
                    {entry.score}/100
                    {entry.validated_at
                      ? ` · ${format.dateTime(new Date(entry.validated_at), { dateStyle: "medium" })}`
                      : null}
                  </small>
                </div>
              </div>
            ))}
          </section>

          <section className="va-list" data-testid="report-works">
            <h2>{t("works")}</h2>
            {evidence === "failed" ? (
              <>
                <p role="alert" className="va-note">{t("worksFailed")}</p>
                <Button variant="ghost" onClick={onRetry}>{t("retry")}</Button>
              </>
            ) : null}
            {evidence?.length === 0 ? <p className="va-note">{t("noWorks")}</p> : null}
            {(evidence === "failed" ? [] : (evidence ?? [])).map((item) => (
              <details key={item.id} className="va-file">
                <summary className="[overflow-wrap:anywhere]">{evidenceName(item)}</summary>
                {item.node_title ? <small>{item.node_title}</small> : null}
                <EvidenceBody kind={item.kind} body={item.body} />
              </details>
            ))}
          </section>

          {profile.length > 0 && (
            <section className="va-list" data-testid="report-profile">
              <h2>{t("profile")}</h2>
              {profile.map(([label, value]) => (
                <div key={label}>
                  <div className="min-w-0">
                    <small>{label}</small>
                    <span className="[overflow-wrap:anywhere]">{value}</span>
                  </div>
                </div>
              ))}
            </section>
          )}
        </aside>
      </div>

      <AssistantDrawer
        role={assistant}
        onRole={setAssistant}
        onClose={() => setAssistant(null)}
        roadmapTitle={title}
      />
    </main>
  );
}
