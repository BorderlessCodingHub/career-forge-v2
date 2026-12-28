// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RoadmapNode } from "@/types/contracts";

import { SkillMap } from "./SkillMap";

function node(id: string, title: string, prerequisites: string[], extra: Partial<RoadmapNode> = {}): RoadmapNode {
  return {
    node_id: id,
    title,
    category: "core",
    description: "",
    icon: "",
    side: "left",
    sort_order: 0,
    prerequisites,
    outcomes: [],
    rubric: [],
    status: "bloqueado",
    mastery_score: 0,
    tasks: [],
    references: [],
    checklist_completed: 0,
    checklist_total: 0,
    ...extra,
  };
}

/** One start, two branches, one meeting point. */
const DIAMOND = [
  node("embed", "Embeddings", [], { status: "aprovado" }),
  node("search", "Vector search", ["embed"], { status: "em_estudo" }),
  node("lexical", "Lexical search", ["embed"], { status: "recomendado" }),
  node("hybrid", "Hybrid search", ["search", "lexical"]),
];

afterEach(cleanup);

function levels() {
  return screen
    .getAllByTestId("map-level")
    .map((row) => within(row).getAllByRole("button").map((tile) => tile.dataset.testid));
}

describe("skill map", () => {
  it("puts branches side by side and the Node that needs both after them", () => {
    render(<SkillMap categories={[{ id: "core", label: "Core" }]} nodes={DIAMOND} />);
    expect(levels()).toEqual([
      ["roadmap-node-embed"],
      ["roadmap-node-search", "roadmap-node-lexical"],
      ["roadmap-node-hybrid"],
    ]);
  });

  it("says in words what each Node needs and its status", () => {
    render(<SkillMap categories={[{ id: "core", label: "Core" }]} nodes={DIAMOND} />);
    const hybrid = screen.getByTestId("roadmap-node-hybrid");
    expect(hybrid.textContent).toContain("Needs Vector search, Lexical search");
    expect(hybrid.textContent).toContain("Blocked");
    expect(hybrid.querySelector("svg")).toBeTruthy();
  });

  it("keeps a Node whose group or prerequisite the Roadmap does not list", () => {
    render(
      <SkillMap
        categories={[{ id: "core", label: "Core" }]}
        nodes={[...DIAMOND, node("extra", "Extra", ["gone"], { category: "other" })]}
      />,
    );
    const extra = screen.getByTestId("roadmap-node-extra");
    expect(extra.textContent).not.toContain("Needs");
  });

  it("survives Nodes that wait for each other", () => {
    render(
      <SkillMap
        categories={[{ id: "core", label: "Core" }]}
        nodes={[node("a", "A", ["b"]), node("b", "B", ["a"])]}
      />,
    );
    expect(screen.getAllByTestId(/^roadmap-node-.$/)).toHaveLength(2);
  });

  it("numbers the zones of a forged Roadmap and folds them", () => {
    render(
      <SkillMap
        categories={[{ id: "ai_generated", label: "Plano gerado por IA" }]}
        nodes={DIAMOND.map((item) => ({ ...item, category: "ai_generated" }))}
      />,
    );
    const zones = screen.getAllByRole("heading").map((heading) => heading.textContent);
    expect(zones).toEqual(["01Stage", "02Stage", "03Stage"]);
    fireEvent.click(screen.getByRole("button", { name: /^02/ }));
    expect(screen.queryByTestId("roadmap-node-search")).toBeNull();
    expect(screen.getByTestId("roadmap-node-hybrid")).toBeTruthy();
  });

  it("opens the zone of a Node chosen outside the map", () => {
    const props = { categories: [], nodes: DIAMOND };
    const { rerender } = render(<SkillMap {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /^03/ }));
    expect(screen.queryByTestId("roadmap-node-hybrid")).toBeNull();
    rerender(<SkillMap {...props} selectedNodeId="hybrid" />);
    expect(screen.getByTestId("roadmap-node-hybrid").getAttribute("aria-pressed")).toBe("true");
  });

  it("opens the Node she picks", () => {
    const onSelectNode = vi.fn();
    render(
      <SkillMap categories={[{ id: "core", label: "Core" }]} nodes={DIAMOND} onSelectNode={onSelectNode} />,
    );
    fireEvent.click(screen.getByTestId("roadmap-node-lexical"));
    expect(onSelectNode).toHaveBeenCalledWith("lexical");
  });
});

describe("map tiles", () => {
  it("show the finished activities, and on a wide screen what a blocked Node waits for", () => {
    render(
      <SkillMap
        categories={[]}
        nodes={DIAMOND.map((item) => ({ ...item, checklist_completed: 1, checklist_total: 4 }))}
      />,
    );
    const waits = (id: string) => screen.getByTestId(`roadmap-node-${id}`).querySelector("[data-needs]");
    expect(screen.getByTestId("roadmap-node-search").textContent).toContain("1/4");
    expect(waits("hybrid")?.className).not.toContain("hidden");
    // The lines already show it for a Node that is open.
    expect(waits("search")?.className).toContain("min-[901px]:hidden");
  });

  it("stay folded when the Roadmap is read again", () => {
    const { rerender } = render(<SkillMap categories={[]} nodes={DIAMOND} selectedNodeId="hybrid" />);
    fireEvent.click(screen.getByRole("button", { name: /^03/ }));
    rerender(<SkillMap categories={[]} nodes={DIAMOND.map((item) => ({ ...item }))} selectedNodeId="hybrid" />);
    expect(screen.queryByTestId("roadmap-node-hybrid")).toBeNull();
  });
});
