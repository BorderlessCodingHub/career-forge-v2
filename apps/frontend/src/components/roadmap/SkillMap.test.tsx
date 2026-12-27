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
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("names the group of a forged Roadmap in her language", () => {
    render(
      <SkillMap
        categories={[{ id: "ai_generated", label: "Plano gerado por IA" }]}
        nodes={DIAMOND.map((item) => ({ ...item, category: "ai_generated" }))}
      />,
    );
    expect(screen.getByRole("heading").textContent).toContain("Your plan");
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
