import { describe, expect, it } from "vitest";

import type { RoadmapForgeEvent } from "@/types/contracts";

import { FORGE_STAGES, forgeProgress } from "./forge-stages";

const say = (step: string, text = step): RoadmapForgeEvent => ({ type: "reasoning_delta", step, text });

describe("forge stages", () => {
  it("starts with nothing finished", () => {
    expect(forgeProgress([])).toEqual({ done: 0, note: null, sources: [], skills: null });
  });

  it("follows the steps of the run and keeps the sources it found", () => {
    const source = { title: "Docs", url: "https://example.com/docs" };
    const progress = forgeProgress([
      say("load_topics"),
      say("analyze_gaps"),
      say("research_enrich"),
      { type: "artifact_found", label: "Sources", detail: "", sources: [source, source] },
    ]);
    expect(progress).toMatchObject({ done: 2, note: "Sources", sources: [source] });
  });

  it("never goes back when a step repeats or has no stage", () => {
    expect(forgeProgress([say("accumulate_graph"), say("research_enrich"), say("other")]).done).toBe(3);
  });

  it("finishes only with the graph", () => {
    const saving = [
      say("accumulate_graph"),
      { type: "step_complete", step: "accumulate_graph" } as RoadmapForgeEvent,
    ];
    expect(forgeProgress(saving).done).toBe(FORGE_STAGES.length - 1);
    const ready = forgeProgress([
      ...saving,
      { type: "graph_ready", graph: [{ node_id: "a", status: "recomendado", mastery_score: 0 }] },
    ]);
    expect(ready).toMatchObject({ done: FORGE_STAGES.length, skills: 1 });
  });
});
