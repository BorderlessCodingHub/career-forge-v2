// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RoadmapNode } from "@/types/contracts";

import { NodeDrawer } from "./NodeDrawer";

vi.mock("@/lib/api-client", () => ({
  getKnowledgeGaps: vi.fn().mockResolvedValue([]),
}));

afterEach(cleanup);

const node: RoadmapNode = {
  node_id: "http-basics",
  title: "HTTP basics",
  category: "foundations",
  description: "",
  icon: "code",
  side: "left",
  sort_order: 1,
  prerequisites: [],
  outcomes: [],
  rubric: [],
  status: "em_estudo",
  mastery_score: 20,
  tasks: [],
  references: [
    {
      id: "mdn-http",
      title: "MDN HTTP",
      url: "https://developer.mozilla.org/en-US/docs/Web/HTTP",
      done: false,
    },
  ],
  checklist_completed: 0,
  checklist_total: 1,
};

describe("NodeDrawer", () => {
  it("leaves the activity lists to the study screen", () => {
    render(
      <NodeDrawer
        open
        node={node}
        onClose={() => undefined}
      />,
    );

    expect(screen.queryByText("MDN HTTP")).toBeNull();
    expect(screen.getByText("0 / 1")).toBeTruthy();
    expect(screen.getByTestId("study-node-cta").getAttribute("href")).toBe("/study?node=http-basics");
  });

  it("does not offer the skill lesson", () => {
    render(
      <NodeDrawer
        open
        node={{
          ...node,
          canonical: { skill_id: "http-basics", title: "HTTP deep-dive" },
        }}
        onClose={() => undefined}
      />,
    );

    expect(screen.queryByTestId("canonical-skill-content")).toBeNull();
    expect(screen.queryByTestId("open-canonical-learn")).toBeNull();
    expect(screen.queryByRole("link", { name: "HTTP deep-dive" })).toBeNull();
    expect(screen.queryByText("HTTP deep-dive")).toBeNull();

    const validate = screen.getByTestId("validate-node-cta");
    expect(validate.closest("a")?.getAttribute("href")).toBe(
      "/validate?node=http-basics",
    );
  });
});

describe("NodeDrawer mastery", () => {
  const show = (changes: Partial<RoadmapNode>) =>
    render(
      <NodeDrawer
        open
        node={{ ...node, ...changes }}
        roadmapId="trail-1"
        onClose={() => undefined}
      />,
    );

  it("does not read finished activities as mastery", () => {
    show({ checklist_completed: 1, references: [{ ...node.references[0], done: true }] });
    expect(screen.getByTestId("node-mastery").textContent).toBe("Not validated yet");
  });

  it("keeps the mastery when a review is recommended", () => {
    show({ status: "aprovado", mastery_score: 90, review_recommended: true });
    expect(screen.getByTestId("node-mastery").textContent).toBe("Validated at 90/100");
    expect(screen.getByText(/Validated · Review recommended/)).toBeTruthy();
  });

  it("offers early mastery on a locked skill, on the trail being shown", () => {
    show({ status: "bloqueado" });
    expect(screen.getByTestId("early-mastery-note")).toBeTruthy();
    expect(
      screen.getByTestId("validate-node-cta").closest("a")?.getAttribute("href"),
    ).toBe("/validate?node=http-basics&roadmap=trail-1");
  });

  it("names what a locked skill waits for and leads to it", () => {
    const onSelect = vi.fn();
    render(
      <NodeDrawer
        open
        node={{ ...node, status: "bloqueado" }}
        missing={[{ node_id: "tcp", title: "TCP" }]}
        onClose={() => undefined}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "TCP" }));
    expect(onSelect).toHaveBeenCalledWith("tcp");
    expect(screen.getByTestId("study-node-cta")).toBeTruthy();
  });
});

it("keeps the keyboard inside the sheet of a phone", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const sheet = (open: boolean) => (
    <div>
      <p data-testid="map">map</p>
      <NodeDrawer open={open} node={node} onClose={() => undefined} />
    </div>
  );
  const { rerender } = render(sheet(true));
  expect(screen.getByTestId("map").hasAttribute("inert")).toBe(true);
  expect(screen.getByTestId("node-drawer-backdrop").hasAttribute("inert")).toBe(false);
  rerender(sheet(false));
  expect(screen.getByTestId("map").hasAttribute("inert")).toBe(false);
  vi.unstubAllGlobals();
});
