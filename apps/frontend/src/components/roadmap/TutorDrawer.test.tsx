// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { getTutorContext, sendTutorMessage } from "@/lib/api-client";
import type { RoadmapNode, TutorContext, TutorRunResponse } from "@/types/contracts";
import { TutorDrawer } from "./TutorDrawer";

vi.mock("@/lib/api-client", () => ({
  getTutorContext: vi.fn(),
  sendTutorMessage: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function drawer(id: string, open = true) {
  const node: RoadmapNode = {
    node_id: id, title: id, category: "", description: "", icon: "", side: "left",
    sort_order: 0, prerequisites: [], outcomes: [], rubric: [], status: "em_estudo",
    mastery_score: 0, tasks: [], references: [], checklist_completed: 0, checklist_total: 0,
  };
  return <TutorDrawer open={open} node={node} onClose={vi.fn()} />;
}

function context(concept: string): TutorContext {
  return { key_concepts: [concept], references: [], open_gaps: [] };
}

it("preserves messages when the same node is recreated", async () => {
  vi.mocked(getTutorContext).mockResolvedValue(context("first"));
  vi.mocked(sendTutorMessage).mockResolvedValue({
    run_id: "run", events: [], status: "done",
    tutor: { reply: "answer", references: [], used_concepts: [], context: context("first") },
  });
  const { rerender } = render(drawer("a"));
  fireEvent.change(screen.getByTestId("tutor-input"), { target: { value: "question" } });
  fireEvent.click(screen.getByTestId("tutor-send"));
  await screen.findByText("answer");
  rerender(drawer("a"));
  expect(screen.getByText("answer")).toBeTruthy();
  expect(getTutorContext).toHaveBeenCalledOnce();
});

it.each(["switch", "reopen"])("ignores a delayed context after %s", async action => {
  let finish!: (value: TutorContext) => void;
  const pending = new Promise<TutorContext>(resolve => { finish = resolve; });
  vi.mocked(getTutorContext).mockReturnValueOnce(pending).mockResolvedValue(context("current"));
  const { rerender } = render(drawer("a"));
  if (action === "reopen") rerender(drawer("a", false));
  rerender(drawer(action === "switch" ? "b" : "a"));
  await screen.findByText("current");
  await act(async () => { finish(context("obsolete")); });
  expect(screen.getByText("current")).toBeTruthy();
  expect(screen.queryByText("obsolete")).toBeNull();
});

it("discards a reply sent to the previous node", async () => {
  let finish!: (response: TutorRunResponse) => void;
  const pending = new Promise<TutorRunResponse>(resolve => { finish = resolve; });
  vi.mocked(sendTutorMessage).mockReturnValueOnce(pending);
  vi.mocked(getTutorContext).mockResolvedValue(context("current"));
  const { rerender } = render(drawer("a"));
  fireEvent.change(screen.getByTestId("tutor-input"), { target: { value: "question" } });
  fireEvent.click(screen.getByTestId("tutor-send"));
  expect(sendTutorMessage).toHaveBeenCalledOnce();
  rerender(drawer("b"));
  await act(async () => {
    finish({
      run_id: "run", events: [], status: "done",
      tutor: { reply: "late answer", references: [], used_concepts: [], context: context("old") },
    });
  });
  expect(screen.queryByText("late answer")).toBeNull();
  expect(screen.getByText("current")).toBeTruthy();
});
