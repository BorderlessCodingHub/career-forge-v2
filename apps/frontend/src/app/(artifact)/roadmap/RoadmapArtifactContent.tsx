"use client";

import { ArrowRight, MessageSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import { NodeDrawer, SkillMap, SkillMapSkeleton } from "@/components/roadmap";
import { PageHeading } from "@/components/studio";
import { Button } from "@/components/ui";
import { clearAdaptiveSession, getAdaptiveSession } from "@/lib/adaptive-session";
import { continuityOpenNodeId } from "@/lib/continuity-landing";
import {
  getRoadmap,
  getStudyDesk,
  patchRoadmapChecklist,
  recordRoadmapPresence,
  syncRoadmap,
} from "@/lib/api-client";
import { clearForgeGraph, getForgeGraph } from "@/lib/forge-session";
import {
  clearVideoReferencesPending,
  roadmapHasVideoReference,
  VIDEO_REFERENCES_PENDING_KEY,
  videoReferencesPending,
} from "@/lib/video-reference-watch";
import { nodePath } from "@/lib/study-path";
import { trailProgress } from "@/lib/trail-progress";
import { useTrailTitle } from "@/lib/trail-title";
import type {
  ForgeGraphNode,
  RoadmapNode,
  RoadmapRecommendation,
  RoadmapResponse,
  RoadmapSyncNode,
  StudyDesk,
} from "@/types/contracts";

function forgeGraphToSyncNodes(graph: ForgeGraphNode[]): RoadmapSyncNode[] {
  return graph.map((node) => ({
    ...node,
    title: node.title ?? node.node_id,
  }));
}

export default function RoadmapArtifactPageContent() {
  const t = useTranslations("roadmap");
  const trailTitle = useTrailTitle();
  const searchParams = useSearchParams();
  const adaptiveMode = searchParams.get("adaptive") === "1";
  const nodeFromQuery = searchParams.get("node");
  const fromContinuity = searchParams.get("from") === "continuity";
  const fromPractice = searchParams.get("from") === "practice";
  const prevAdaptiveMode = useRef<boolean | null>(null);
  const presenceSent = useRef(false);

  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [highlightNodeId, setHighlightNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [assistant, setAssistant] = useState<AssistantRole | null>(null);
  const [stopped, setStopped] = useState<StudyDesk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adaptiveSessionMissing, setAdaptiveSessionMissing] = useState(false);

  const showingAdaptiveView = adaptiveMode && !adaptiveSessionMissing;

  const closeDrawer = useCallback(() => {
    const closingNodeId = selectedNodeId;
    setSelectedNodeId(null);
    if (!closingNodeId) return;
    requestAnimationFrame(() => {
      const trigger = document.querySelector<HTMLButtonElement>(
        `[data-testid="roadmap-node-${closingNodeId}"]`,
      );
      trigger?.focus();
    });
  }, [selectedNodeId]);

  const loadRoadmap = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAdaptiveSessionMissing(false);

    const adaptiveSession = adaptiveMode ? getAdaptiveSession() : null;
    if (adaptiveMode && !adaptiveSession) {
      setAdaptiveSessionMissing(true);
    }

    try {
      // Never re-sync the forge graph in adaptive mode — the recalibrated user
      // graph is already persisted server-side and a re-sync would overwrite it.
      if (!adaptiveMode) {
        const forgeGraph = getForgeGraph();
        if (forgeGraph?.length) {
          await syncRoadmap(forgeGraphToSyncNodes(forgeGraph));
          clearForgeGraph();
        }
      }

      // Always read fresh server state so async-injected remediation tasks + gaps
      // (HAC-67/68/69) show up, even in adaptive mode — the snapshot only picked
      // the highlighted node. HAC-72.
      const data = await getRoadmap();
      setRoadmap(data);
      if (roadmapHasVideoReference(data.nodes)) {
        clearVideoReferencesPending();
      }
      if (!presenceSent.current) {
        presenceSent.current = true;
        void recordRoadmapPresence();
      }

      const openNodeId = continuityOpenNodeId(
        data.nodes,
        nodeFromQuery,
        fromContinuity,
      );
      if (adaptiveSession) {
        setHighlightNodeId(adaptiveSession.nodeId);
        setSelectedNodeId(adaptiveSession.nodeId);
      } else if (openNodeId) {
        setHighlightNodeId(openNodeId);
        setSelectedNodeId(openNodeId);
      } else {
        setHighlightNodeId(null);
        setSelectedNodeId(null);
      }
    } catch (err) {
      if (adaptiveSession) {
        // Fallback to the client snapshot if the server is unreachable.
        setRoadmap(adaptiveSession.roadmap);
        setHighlightNodeId(adaptiveSession.nodeId);
        setSelectedNodeId(adaptiveSession.nodeId);
      } else {
        setError(err instanceof Error ? err.message : t("loadFailed"));
      }
    } finally {
      setLoading(false);
    }
  }, [adaptiveMode, fromContinuity, nodeFromQuery, t]);

  useEffect(() => {
    void loadRoadmap();
  }, [loadRoadmap]);

  // Where she stopped, which may not be the recommendation.
  useEffect(() => {
    let cancelled = false;
    void getStudyDesk()
      .then((desk) => {
        if (!cancelled) setStopped(desk.position ? desk : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshRoadmap = useCallback(async () => {
    try {
      const data = await getRoadmap();
      setRoadmap(data);
      if (roadmapHasVideoReference(data.nodes)) {
        clearVideoReferencesPending();
      }
    } catch {
      /* keep the roadmap already on screen */
    }
  }, []);

  // Her Coding agent may have ticked an item while this tab was behind the editor.
  useEffect(() => {
    const refresh = () => void refreshRoadmap();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refreshRoadmap]);

  useEffect(() => {
    let cancelled = false;
    let timers: ReturnType<typeof setTimeout>[] = [];

    const arm = () => {
      timers.forEach(clearTimeout);
      timers = [];
      if (!videoReferencesPending()) return;
      // The pass searches after the stream closes. Keep looking for a minute.
      const refreshAt = [4000, 12000, 24000, 40000, 60000];
      refreshAt.forEach((ms, index) => {
        timers.push(
          setTimeout(() => {
            if (cancelled || !videoReferencesPending()) return;
            void refreshRoadmap().finally(() => {
              if (index === refreshAt.length - 1) clearVideoReferencesPending();
            });
          }, ms),
        );
      });
    };

    arm();
    const onStorage = (event: StorageEvent) => {
      if (event.key === VIDEO_REFERENCES_PENDING_KEY && event.newValue === "1") {
        arm();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      window.removeEventListener("storage", onStorage);
    };
  }, [refreshRoadmap]);

  // After a mock interview the gap classifier still runs, so the
  // remediation tasks + focos land server-side a few seconds later. Poll briefly
  // to surface them without forcing a manual navigation back to /roadmap. HAC-72.
  useEffect(() => {
    if (!adaptiveMode && !fromPractice) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const refresh = async () => {
      try {
        const data = await getRoadmap();
        if (!cancelled) setRoadmap(data);
      } catch {
        /* keep current state on transient errors */
      }
    };
    [4000, 9000, 14000].forEach((ms) => timers.push(setTimeout(refresh, ms)));
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [adaptiveMode, fromPractice]);

  useEffect(() => {
    if (prevAdaptiveMode.current === true && !adaptiveMode) {
      clearAdaptiveSession();
    }
    prevAdaptiveMode.current = adaptiveMode;
  }, [adaptiveMode]);

  const selectedNode: RoadmapNode | null =
    roadmap?.nodes.find((node) => node.node_id === selectedNodeId) ?? null;

  const roadmapId = roadmap?.roadmap_id ?? null;
  const recommendation = roadmap?.recommendation ?? null;
  const recommendedNode = roadmap?.nodes.find(
    (node) => node.node_id === recommendation?.node_id,
  );

  const handleChecklistToggle = useCallback(
    async (
      nodeId: string,
      itemType: "task" | "reference",
      itemId: string,
      done: boolean,
    ) => {
      const updated = await patchRoadmapChecklist(nodeId, {
        item_type: itemType,
        item_id: itemId,
        done,
        roadmap_id: roadmapId,
      });
      setRoadmap(updated);
    },
    [roadmapId],
  );

  const reasonText = ({ reason, prerequisites }: RoadmapRecommendation) =>
    t(`nextReason.${reason}`, { skills: prerequisites.join(", ") });

  const progress = roadmap ? trailProgress(roadmap.nodes) : null;
  // Where she stopped comes before the recommendation: she chose it.
  const focus = stopped?.node ?? recommendedNode ?? null;

  return (
    <main
      className="studio-page" data-width="wide"
      data-screen={showingAdaptiveView ? "adaptive-state" : "roadmap"}
      data-mode="artifact"
      data-testid="roadmap"
    >
      <PageHeading
        eyebrow={
          progress
            ? t("eyebrow", { validated: progress.validated, total: progress.skills })
            : t("artifactEyebrow")
        }
        title={roadmap ? trailTitle(roadmap.track.title) : t("artifactEyebrow")}
        lead={showingAdaptiveView ? t("adaptiveTrail") : t("clickNode")}
        actions={
          <>
            <Link href="/forges" data-button="ghost" className="border border-border px-4 text-sm">
              {t("allTrails")}
            </Link>
            <Button variant="ghost" onClick={() => setAssistant("mentor")} data-testid="open-mentor">
              <MessageSquare className="h-4 w-4 text-accent-ink" aria-hidden />
              {t("mentorOpen")}
            </Button>
          </>
        }
      />

      {error && (
        <p
          role="alert"
          className="mb-6 max-w-xl rounded-md border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      {loading && <SkillMapSkeleton label={t("loadingTrail")} />}

      {roadmap && !loading && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(290px,1fr)]">
          <aside className="space-y-5 lg:sticky lg:top-6 lg:order-2" data-testid="roadmap-focus">
            {focus && (
              <section className="rounded-card border border-border bg-surface p-6">
                <p className="studio-tag">{t(stopped ? "resumeTitle" : "nextTitle")}</p>
                <h2 className="mt-3 text-[clamp(1.5rem,2.2vw,2.25rem)] leading-tight tracking-tight text-text-primary [overflow-wrap:anywhere]">
                  {focus.title}
                </h2>
                {!stopped && recommendation && (
                  <p className="mt-3 text-sm leading-6 text-text-secondary">
                    {reasonText(recommendation)}
                  </p>
                )}
                {stopped && focus.description && (
                  <p className="mt-3 text-sm leading-6 text-text-secondary">{focus.description}</p>
                )}
                <div className="mt-5 flex flex-col gap-2">
                  <Link
                    href={nodePath("/study", focus.node_id, roadmapId)}
                    data-button="primary"
                    className="bg-accent px-4 text-sm text-white"
                    data-testid="roadmap-resume"
                  >
                    {t(stopped ? "resumeStudy" : "study")}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                  <Button variant="ghost" onClick={() => setSelectedNodeId(focus.node_id)}>
                    {t("details")}
                  </Button>
                </div>
              </section>
            )}
            {stopped && recommendation && recommendedNode && recommendedNode.node_id !== focus?.node_id && (
              <button
                type="button"
                onClick={() => setSelectedNodeId(recommendedNode.node_id)}
                className="block w-full rounded-card border border-border p-5 text-left transition hover:border-accent-ink"
                data-testid="roadmap-recommendation"
              >
                <span className="block text-xs text-text-muted">{t("nextTitle")}</span>
                <span className="mt-1 block font-bold text-text-primary">{recommendedNode.title}</span>
                <span className="mt-1 block text-sm leading-6 text-text-secondary">
                  {reasonText(recommendation)}
                </span>
              </button>
            )}
          </aside>

          <SkillMap
            categories={roadmap.categories}
            nodes={roadmap.nodes}
            selectedNodeId={selectedNodeId ?? highlightNodeId}
            recommendation={recommendation}
            onSelectNode={setSelectedNodeId}
          />
        </div>
      )}

      <NodeDrawer
        node={selectedNode}
        roadmapId={roadmapId}
        categories={roadmap?.categories}
        onClose={closeDrawer}
        onOpenTutor={() => setAssistant("tutor")}
        onChecklistToggle={handleChecklistToggle}
      />

      <AssistantDrawer
        role={assistant}
        onRole={setAssistant}
        onClose={() => setAssistant(null)}
        node={selectedNode}
        roadmapId={roadmapId}
        roadmapTitle={roadmap ? trailTitle(roadmap.track.title) : undefined}
      />
    </main>
  );
}
