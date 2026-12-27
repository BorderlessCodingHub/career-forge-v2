"use client";

import { MessageSquare, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import { NodeDrawer, SkillMap, SkillMapSkeleton } from "@/components/roadmap";
import { PageHeading } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import { clearAdaptiveSession, getAdaptiveSession } from "@/lib/adaptive-session";
import { continuityOpenNodeId } from "@/lib/continuity-landing";
import {
  getRoadmap,
  getStudyDesk,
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

  const roadmapId = roadmap?.roadmap_id ?? null;
  const recommendation = roadmap?.recommendation ?? null;
  const recommendedNode = roadmap?.nodes.find(
    (node) => node.node_id === recommendation?.node_id,
  );

  const reasonText = ({ reason, prerequisites }: RoadmapRecommendation) =>
    t(`nextReason.${reason}`, { skills: prerequisites.join(", ") });

  const progress = roadmap ? trailProgress(roadmap.nodes) : null;
  const find = (nodeId?: string | null) => roadmap?.nodes.find((node) => node.node_id === nodeId);
  const stoppedNode = find(stopped?.node?.node_id);
  // Her choice, then where she stopped, then the recommendation.
  const shown =
    find(selectedNodeId ?? highlightNodeId) ??
    stoppedNode ??
    recommendedNode ??
    roadmap?.nodes[0] ??
    null;
  const isNext = shown !== null && shown === recommendedNode;
  const reason =
    isNext && recommendation
      ? { title: t("nextTitle"), text: reasonText(recommendation) }
      : shown && shown === stoppedNode
        ? { title: t("resumeTitle") }
        : null;
  const goNext =
    recommendedNode && !isNext ? () => setSelectedNodeId(recommendedNode.node_id) : undefined;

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
        lead={showingAdaptiveView ? t("adaptiveTrail") : undefined}
        actions={
          <>
            <ButtonLink href="/forges" variant="ghost">
              {t("allTrails")}
            </ButtonLink>
            <Button variant="ghost" onClick={() => setAssistant("mentor")} data-testid="open-mentor">
              <MessageSquare className="h-4 w-4 text-accent-ink" aria-hidden />
              {t("mentorOpen")}
            </Button>
            {recommendedNode ? (
              <Button
                variant="ghost"
                onClick={() => setSelectedNodeId(recommendedNode.node_id)}
                data-testid="roadmap-recommendation"
              >
                {t("nextSkill")}
                <Target className="h-4 w-4 text-accent-ink" aria-hidden />
              </Button>
            ) : null}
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
        <div className="st-map-grid">
          <SkillMap
            categories={roadmap.categories}
            nodes={roadmap.nodes}
            selectedNodeId={shown?.node_id}
            recommendation={recommendation}
            onSelectNode={setSelectedNodeId}
          />
          <NodeDrawer
            node={shown}
            roadmapId={roadmapId}
            missing={shown?.prerequisites.flatMap((id) => {
              const before = find(id);
              return before && before.status !== "aprovado" ? [before] : [];
            })}
            reason={reason}
            open={selectedNodeId !== null}
            onClose={closeDrawer}
            onSelect={setSelectedNodeId}
            onOpenTutor={() => setAssistant("tutor")}
            onNext={goNext}
          />
        </div>
      )}

      <AssistantDrawer
        role={assistant}
        onRole={setAssistant}
        onClose={() => setAssistant(null)}
        node={shown}
        roadmapId={roadmapId}
        roadmapTitle={roadmap ? trailTitle(roadmap.track.title) : undefined}
      />
    </main>
  );
}
