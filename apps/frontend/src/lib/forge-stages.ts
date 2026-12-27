import type { RoadmapForgeEvent } from "@/types/contracts";

export const FORGE_STAGES = ["diagnosis", "skills", "materials", "connect", "save"] as const;
export type ForgeStage = (typeof FORGE_STAGES)[number];

/** The stage each step of the graph belongs to. An unknown step stays in the current stage. */
const STAGE_OF_STEP: Record<string, number> = {
  load_topics: 0,
  analyze_gaps: 1,
  research_enrich: 2,
  accumulate_graph: 3,
  revise_plan: 3,
};

type Source = { title: string; url: string };

export type ForgeProgress = {
  /** Finished stages. All of them only when the Roadmap is ready. */
  done: number;
  /** The last thing the server said about the current stage. */
  note: string | null;
  sources: Source[];
  skills: number | null;
};

/** Where the run is, read only from the events the server sent. */
export function forgeProgress(events: RoadmapForgeEvent[]): ForgeProgress {
  let done = 0;
  let note: string | null = null;
  let skills: number | null = null;
  const sources = new Map<string, Source>();

  for (const event of events) {
    if (event.type === "graph_ready") {
      done = FORGE_STAGES.length;
      note = null;
      skills = event.graph.length;
      continue;
    }
    if (event.type === "reasoning_delta") {
      // The stream may repeat a step. The stages only move forward.
      const stage = Math.max(done, STAGE_OF_STEP[event.step] ?? done);
      done = stage;
      note = event.text;
    }
    if (event.type === "step_complete" && event.step === "accumulate_graph") {
      done = Math.max(done, FORGE_STAGES.length - 1);
      note = null;
    }
    if (event.type === "artifact_found") {
      note = event.label;
      for (const { title, url } of event.sources ?? []) sources.set(url, { title, url });
    }
  }
  return { done, note, sources: Array.from(sources.values()), skills };
}
