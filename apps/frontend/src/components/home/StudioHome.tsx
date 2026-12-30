"use client";

import { ArrowRight, BookOpen, Map as MapIcon, Plus, Sparkles, Target, type LucideIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { PageHeading, Sheet, StudioArt } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import { fundamentalsPath } from "@/lib/fundamentals";
import { machineOf } from "@/lib/studio-art";
import { nodePath, nodeQuery } from "@/lib/study-path";
import { useTrailTitle } from "@/lib/trail-title";
import type { ForgeArtifactSummary, RoadmapResponse, StudyDesk } from "@/types/contracts";

import { TrailProgressPanel } from "./TrailProgressPanel";

type StudioHomeProps = {
  /** The trail to go on with: the active one, or the newest when none is. */
  current: ForgeArtifactSummary;
  roadmap: RoadmapResponse | null;
  desk: StudyDesk | null;
  /** The name she gave us. */
  name: string | null;
  busy: boolean;
  onOpen: () => void;
  onNew: () => void;
};

function Further({ icon: Icon, tag, title, children, action }: {
  icon: LucideIcon;
  tag: string;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="st-stack">
      <p className="studio-tag flex items-center gap-2">
        <Icon className="h-4 w-4" aria-hidden />
        {tag}
      </p>
      <h2 className="[overflow-wrap:anywhere]">{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function StudioHome({ current, roadmap, desk, name, busy, onOpen, onNew }: StudioHomeProps) {
  const t = useTranslations("home");
  const tRoadmap = useTranslations("roadmap");
  const tBench = useTranslations("bench");
  const format = useFormatter();
  const title = useTrailTitle()(current.title);
  const recommendation = roadmap?.recommendation;
  const next = roadmap?.nodes.find((node) => node.node_id === recommendation?.node_id);
  const chapter = desk?.chapters[0];
  const milestone = current.last_milestone;

  return (
    <main
      className="studio-page"
      data-width="wide"
      data-screen="studio-home"
      data-testid="studio-home"
    >
      <PageHeading
        eyebrow={t("eyebrow")}
        title={name ? t("hello", { name: name.split(" ")[0] }) : t("title")}
        actions={
          <Button variant="ghost" data-testid="landing-new-forge" disabled={busy} onClick={onNew}>
            {t("newTrail")}
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
        }
      />

      <div className="st-home-grid">
        <section className="st-panel st-resume">
          <div className="st-resume-info min-w-0">
            <p className="studio-tag [overflow-wrap:anywhere]">
              {t(current.is_active ? "activeTrail" : "lastTrail", { title })}
            </p>
            <h2 className="[overflow-wrap:anywhere]">{desk?.node.title ?? title}</h2>
            {desk?.node.description ? <p>{desk.node.description}</p> : null}
            <div className="st-row">
              {desk ? (
                <>
                  <ButtonLink
                    href={nodePath("/study", desk.node.node_id, desk.roadmap_id)}
                    data-testid="landing-continue"
                  >
                    {t(desk.position ? "continueStudy" : "startStudy")}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </ButtonLink>
                  <ButtonLink href="/roadmap" variant="quiet" data-testid="landing-map">
                    {t("seeMap")}
                    <MapIcon className="h-4 w-4" aria-hidden />
                  </ButtonLink>
                </>
              ) : (
                <Button data-testid="landing-continue" disabled={busy} onClick={onOpen}>
                  {t("openTrail")}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              )}
            </div>
          </div>
          <Sheet>
            <StudioArt goalId={current.goal_id} value={1 + current.validated} />
          </Sheet>
        </section>
        <TrailProgressPanel
          progress={{
            skills: current.skills,
            validated: current.validated,
            studyPct: current.study_pct,
          }}
        />
      </div>

      <div className="st-further">
        {next && recommendation ? (
          <Further
            icon={Sparkles}
            tag={t("recommended")}
            title={next.title}
            action={
              <ButtonLink href={`/roadmap?${nodeQuery(next.node_id).toString()}`} variant="quiet">
                {t("seeOnMap")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            }
          >
            {tRoadmap(`nextReason.${recommendation.reason}`, {
              skills: recommendation.prerequisites.join(", "),
            })}
          </Further>
        ) : roadmap && roadmap.nodes.every((node) => node.status === "aprovado") ? (
          <Further
            icon={Sparkles}
            tag={t("recommended")}
            title={t("allDone")}
            action={
              <ButtonLink href="/?new=1" variant="quiet">
                {t("newTrail")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            }
          >
            {t("allDoneNote")}
          </Further>
        ) : null}
        {chapter ? (
          <Further
            icon={BookOpen}
            tag={t("reading")}
            title={chapter.title}
            action={
              <ButtonLink
                href={`${fundamentalsPath(chapter.goal_id)}#${chapter.section_id}`}
                variant="quiet"
              >
                {t("readChapter")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            }
          >
            {t("readingNote", { track: tBench(`short.${machineOf(chapter.goal_id)}`) })}
          </Further>
        ) : null}
        <Further
          icon={Target}
          tag={t("milestone")}
          title={milestone?.title ?? t("firstTrail")}
          action={
            <ButtonLink href="/report" variant="quiet">
              {t("achievements")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
          }
        >
          {milestone
            ? t("milestoneNote", {
                date: format.dateTime(new Date(milestone.validated_at), { dateStyle: "long" }),
              })
            : t("firstTrailNote")}
        </Further>
      </div>
    </main>
  );
}
