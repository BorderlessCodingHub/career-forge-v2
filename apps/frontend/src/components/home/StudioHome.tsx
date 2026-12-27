"use client";

import Link from "next/link";
import { ArrowRight, Compass, Layers, Map as MapIcon, Plus, RefreshCw, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { PageHeading, StudioArt } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import { nodePath } from "@/lib/study-path";
import { trailProgress } from "@/lib/trail-progress";
import { useTrailTitle } from "@/lib/trail-title";
import type { ForgeArtifactSummary, RoadmapResponse, StudyDesk } from "@/types/contracts";

import { TrailProgressPanel } from "./TrailProgressPanel";

type StudioHomeProps = {
  trails: ForgeArtifactSummary[];
  /** The trail to go on with: the active one, or the newest when none is. */
  current: ForgeArtifactSummary;
  roadmap: RoadmapResponse | null;
  desk: StudyDesk | null;
  hasDiagnosis: boolean;
  busy: boolean;
  /** Another action on the page is the main one now. */
  quietPrimary: boolean;
  onOpen: () => void;
  onNew: () => void;
  onReuseDiagnosis: () => void;
};

function Further({ icon: Icon, tag, title, children, action }: {
  icon: LucideIcon;
  tag: string;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <section className="flex flex-col items-start border-t border-border pt-6">
      <p className="studio-tag flex items-center gap-2">
        <Icon className="h-4 w-4" aria-hidden />
        {tag}
      </p>
      <h2 className="mt-4 text-2xl tracking-tight text-text-primary [overflow-wrap:anywhere]">{title}</h2>
      <p className="mb-4 mt-3 text-sm leading-6 text-text-secondary">{children}</p>
      <div className="mt-auto">{action}</div>
    </section>
  );
}

const quiet =
  "inline-flex min-h-11 items-center gap-2 text-sm font-bold text-text-primary transition hover:text-accent-ink disabled:text-text-muted";

export function StudioHome({
  trails,
  current,
  roadmap,
  desk,
  hasDiagnosis,
  busy,
  quietPrimary,
  onOpen,
  onNew,
  onReuseDiagnosis,
}: StudioHomeProps) {
  const t = useTranslations("home");
  const tRoadmap = useTranslations("roadmap");
  const title = useTrailTitle()(current.title);
  const primary = quietPrimary ? "ghost" : "primary";
  const recommendation = roadmap?.recommendation;
  const next = roadmap?.nodes.find((node) => node.node_id === recommendation?.node_id);

  return (
    <main
      className="studio-page" data-width="wide"
      data-screen="studio-home"
      data-testid="studio-home"
    >
      <PageHeading
        eyebrow={t("eyebrow")}
        title={t("title")}
        actions={
          <Button variant="ghost" data-testid="landing-new-forge" disabled={busy} onClick={onNew}>
            {t("newTrail")}
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(290px,1fr)]">
        <section className="grid items-center gap-4 rounded-card border border-border bg-surface-well p-6 sm:grid-cols-[1.1fr_1fr] lg:p-10">
          <div className="min-w-0">
            <p className="studio-tag [overflow-wrap:anywhere]">
              {t(current.is_active ? "activeTrail" : "lastTrail", { title })}
            </p>
            <h2 className="mt-4 text-[clamp(1.75rem,3.1vw,3rem)] leading-tight tracking-tight text-text-primary [overflow-wrap:anywhere]">
              {desk?.node.title ?? title}
            </h2>
            {desk?.node.description ? (
              <p className="mt-4 line-clamp-4 text-base leading-7 text-text-secondary">
                {desk.node.description}
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2">
              {desk ? (
                <ButtonLink
                  variant={primary}
                  href={nodePath("/study", desk.node.node_id, desk.roadmap_id)}
                  data-testid="landing-continue"
                >
                  {t(desk.position ? "continueStudy" : "startStudy")}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </ButtonLink>
              ) : (
                <Button variant={primary} data-testid="landing-continue" disabled={busy} onClick={onOpen}>
                  {t("openTrail")}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              )}
              {desk ? (
                <Link href="/roadmap" className={quiet} data-testid="landing-map">
                  {t("seeMap")}
                  <MapIcon className="h-4 w-4 text-accent-ink" aria-hidden />
                </Link>
              ) : null}
            </div>
          </div>
          <div className="studio-sheet hidden sm:block">
            <StudioArt goalId={current.goal_id} />
          </div>
        </section>

        {roadmap ? <TrailProgressPanel progress={trailProgress(roadmap.nodes)} /> : null}
      </div>

      <div className="mt-11 grid gap-8 md:grid-cols-3 md:gap-[3.5%]">
        {recommendation && next && next.node_id !== desk?.node.node_id ? (
          <Further
            icon={Compass}
            tag={tRoadmap("nextTitle")}
            title={next.title}
            action={
              <Link href={`/roadmap?node=${encodeURIComponent(next.node_id)}`} className={quiet}>
                {tRoadmap("details")}
                <ArrowRight className="h-4 w-4 text-accent-ink" aria-hidden />
              </Link>
            }
          >
            {tRoadmap(`nextReason.${recommendation.reason}`, {
              skills: recommendation.prerequisites.join(", "),
            })}
          </Further>
        ) : null}
        <Further
          icon={Layers}
          tag={t("library")}
          title={t("trailCount", { count: trails.length })}
          action={
            <Link href="/forges" className={quiet} data-testid="landing-view-all">
              {t("seeTrails")}
              <ArrowRight className="h-4 w-4 text-accent-ink" aria-hidden />
            </Link>
          }
        >
          {t("libraryNote")}
        </Further>
        {hasDiagnosis ? (
          <Further
            icon={RefreshCw}
            tag={t("diagnosis")}
            title={t("reuseTitle")}
            action={
              <button
                type="button"
                className={quiet}
                data-testid="landing-reforge-profile"
                disabled={busy}
                onClick={onReuseDiagnosis}
              >
                {t("reuse")}
                <ArrowRight className="h-4 w-4 text-accent-ink" aria-hidden />
              </button>
            }
          >
            {t("reuseNote")}
          </Further>
        ) : null}
      </div>
    </main>
  );
}
