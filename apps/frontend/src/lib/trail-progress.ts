import { getTrailChecklistProgressPct } from "@/components/roadmap/checklist-progress-stats";
import type { RoadmapNode } from "@/types/contracts";

export type TrailProgress = { skills: number; validated: number; studyPct: number | null };

/** Mastery and study of one Roadmap, counted apart. */
export function trailProgress(nodes: RoadmapNode[]): TrailProgress {
  return {
    skills: nodes.length,
    validated: nodes.filter((node) => node.status === "aprovado").length,
    studyPct: getTrailChecklistProgressPct(nodes),
  };
}
