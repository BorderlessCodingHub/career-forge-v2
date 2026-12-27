"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import {
  getTrailChecklistProgressPct,
  NodeDrawer,
  VerticalSpine,
  VerticalSpineShell,
  VerticalSpineSkeleton,
} from "@/components/roadmap";
import { TrailProgressRing } from "@/components/ui/TrailProgressRing";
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
import type {
  ForgeGraphNode,
  RoadmapNode,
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

  const trailProgressPct = roadmap ? getTrailChecklistProgressPct(roadmap.nodes) : null;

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

  return (
    <VerticalSpineShell>
      <main
        className="min-h-screen pb-16"
        data-screen={showingAdaptiveView ? "adaptive-state" : "vertical-roadmap"}
        data-mode="artifact"
        data-testid="vertical-roadmap"
      >
        <div className="mx-auto max-w-3xl px-4 pt-6 text-center">
          <p className="text-xs uppercase tracking-widest text-text-muted">{t("artifactEyebrow")}</p>
          <p className="mt-2 text-sm text-text-secondary">
            {showingAdaptiveView ? t("adaptiveTrail") : t("clickNode")}
          </p>
          {trailProgressPct != null && (
            <div className="mt-4 flex flex-col items-center gap-1.5">
              <TrailProgressRing percent={trailProgressPct} />
              <p className="text-[10px] uppercase tracking-widest text-text-muted">
                {t("studyProgress")}
              </p>
            </div>
          )}
        </div>

        {loading && <VerticalSpineSkeleton />}

        {error && (
          <p className="mx-auto mt-6 max-w-lg rounded-md border border-danger/30 bg-danger/10 p-3 text-center text-sm text-danger">
            {error}
          </p>
        )}

        {roadmap && !loading && recommendation && recommendedNode && (
          <button
            type="button"
            onClick={() => setSelectedNodeId(recommendedNode.node_id)}
            className="mx-auto mt-6 block w-[calc(100%-2rem)] max-w-xl rounded-md border border-accent/40 bg-surface-elevated p-4 text-left hover:border-accent"
            data-testid="roadmap-recommendation"
          >
            <span className="block text-xs text-text-muted">{t("nextTitle")}</span>
            <span className="mt-1 block font-semibold text-text-primary">
              {recommendedNode.title}
            </span>
            <span className="mt-1 block text-sm text-text-secondary">
              {t(`nextReason.${recommendation.reason}`, {
                skills: recommendation.prerequisites.join(", "),
              })}
            </span>
          </button>
        )}

        {roadmap && !loading && (
          <div className="mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-xl flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
            {stopped && (
              <Link
                href={nodePath("/study", stopped.node.node_id, stopped.roadmap_id)}
                className="text-text-primary underline underline-offset-4"
                data-testid="roadmap-resume"
              >
                {t("resume", { title: stopped.node.title })}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setAssistant("mentor")}
              className="text-text-secondary underline underline-offset-4 hover:text-text-primary"
              data-testid="open-mentor"
            >
              {t("mentorOpen")}
            </button>
          </div>
        )}

        {roadmap && !loading && (
          <VerticalSpine
            categories={roadmap.categories}
            nodes={roadmap.nodes}
            selectedNodeId={selectedNodeId ?? highlightNodeId}
            recommendation={recommendation}
            onSelectNode={setSelectedNodeId}
          />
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
          roadmapTitle={roadmap?.track.title}
        />
      </main>
    </VerticalSpineShell>
  );
}
