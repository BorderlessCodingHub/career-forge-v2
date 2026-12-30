// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import * as api from "@/lib/api-client";
import type { StudyDesk } from "@/types/contracts";

import StudyDeskContent from "./StudyDeskContent";

const navigation = vi.hoisted(() => ({ search: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => navigation.search }));
vi.mock("@/lib/api-client", () => ({
  deleteStudyEvidence: vi.fn(),
  downloadFundamentalsLab: vi.fn(),
  getStudyDesk: vi.fn(),
  listStudyEvidence: vi.fn(),
  patchRoadmapChecklist: vi.fn(),
  saveStudyEvidence: vi.fn(),
  saveStudyPosition: vi.fn(),
}));

const desk: StudyDesk = {
  roadmap_id: "trail",
  roadmap_title: "RAG",
  goal_id: "rag-engineer",
  active: true,
  node: {
    node_id: "rag-chunking", title: "Chunking", category: "", description: "", icon: "",
    side: "left", sort_order: 0, prerequisites: [], outcomes: [], rubric: [],
    status: "em_estudo", mastery_score: 0, rationale: "Why it matters",
    tasks: [{ id: "t1", title: "Split a manual", evidence_prompt: "the chunks", done: false }],
    references: [{ id: "r1", title: "Doc", url: "https://example.com", done: false }],
    checklist_completed: 0, checklist_total: 2,
  },
  position: { section: "references", reference_id: "r1", focus: true },
  chapters: [
    { goal_id: "rag-engineer", section_id: "rag.m01.c04", title: "Chunking", lab_available: true },
  ],
};

beforeEach(() => {
  navigation.search = new URLSearchParams();
  vi.mocked(api.getStudyDesk).mockResolvedValue(desk);
  vi.mocked(api.listStudyEvidence).mockResolvedValue({ evidence: [], previous: [] });
  vi.mocked(api.downloadFundamentalsLab).mockResolvedValue();
  vi.mocked(api.saveStudyPosition).mockImplementation(async (_where, position) => ({
    focus: false,
    ...position,
  }));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("reopens the section, the Reference and focus mode where she stopped", async () => {
  const { unmount } = render(<StudyDeskContent />);
  expect(await screen.findByTestId("study-last-reference")).toBeTruthy();
  await waitFor(() =>
    expect(document.documentElement.hasAttribute("data-study-focus")).toBe(true),
  );
  const box = screen.getByTestId("study-done-r1") as HTMLInputElement;
  expect(box.checked).toBe(false);
  expect(api.patchRoadmapChecklist).not.toHaveBeenCalled();

  fireEvent.click(screen.getByTestId("study-tab-concepts"));
  await waitFor(() =>
    expect(api.saveStudyPosition).toHaveBeenLastCalledWith(
      { node_id: "rag-chunking", roadmap_id: "trail" },
      { section: "concepts", reference_id: "r1", focus: true },
    ),
  );
  expect(screen.getByTestId("study-chapters").querySelector("a")?.getAttribute("href")).toBe(
    "/fundamentals/rag-engineer?node=rag-chunking&roadmap=trail#rag.m01.c04",
  );
  unmount();
  expect(document.documentElement.hasAttribute("data-study-focus")).toBe(false);
});

it("offers the exercise, the lab of the skill and the request for her editor", async () => {
  navigation.search = new URLSearchParams({ section: "practice" });
  render(<StudyDeskContent />);
  expect(await screen.findByText("Split a manual")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Download lab" }));
  expect(api.downloadFundamentalsLab).toHaveBeenCalledWith("rag-engineer", "rag.m01.c04");
  expect(screen.getByTestId("study-editor").textContent).toContain('node_id "rag-chunking"');
});

it("shows what the Coding agent ticked when she comes back to the tab", async () => {
  navigation.search = new URLSearchParams({ section: "practice" });
  render(<StudyDeskContent />);
  await screen.findByText("Split a manual");
  vi.mocked(api.getStudyDesk).mockResolvedValue({
    ...desk,
    node: { ...desk.node, tasks: [{ ...desk.node.tasks[0], done: true }] },
  });
  fireEvent.focus(window);
  await waitFor(() =>
    expect((screen.getByTestId("study-done-t1") as HTMLInputElement).checked).toBe(true),
  );
});

it("keeps an unsaved evidence draft while she looks at another section", async () => {
  navigation.search = new URLSearchParams({ section: "evidence" });
  render(<StudyDeskContent />);
  fireEvent.change(await screen.findByTestId("evidence-body"), { target: { value: "my notes" } });
  fireEvent.click(screen.getByTestId("study-tab-practice"));
  fireEvent.click(screen.getByTestId("study-tab-evidence"));
  expect((screen.getByTestId("evidence-body") as HTMLTextAreaElement).value).toBe("my notes");

  vi.mocked(api.saveStudyEvidence).mockResolvedValue({
    id: "e1", kind: "explanation", title: "", body: "my notes", updated_at: "", node_id: "rag-chunking",
    sensitive: [{ kind: "email", text: "a@b.co" }],
  });
  fireEvent.click(screen.getByTestId("evidence-save"));
  await waitFor(() =>
    expect(screen.getByTestId("evidence-list").textContent).toContain("my notes"),
  );
  expect(screen.getByTestId("sensitive-notice").textContent).toContain("Email: a@b.co");
});

it("says so when the place where she stopped was not saved", async () => {
  vi.mocked(api.saveStudyPosition).mockRejectedValue(new Error("down"));
  render(<StudyDeskContent />);
  expect(await screen.findByText("We could not save where you stopped.")).toBeTruthy();
});

it("keeps the place she moved to when she reloads a link to a section", async () => {
  window.history.replaceState(null, "", "/study?node=rag-chunking&section=practice");
  navigation.search = new URLSearchParams({ node: "rag-chunking", section: "practice" });
  render(<StudyDeskContent />);
  await screen.findByTestId("study-practice");
  expect(window.location.search).toBe("?node=rag-chunking");
});

it("does not pass the active trail for the one she studies", async () => {
  vi.mocked(api.getStudyDesk).mockResolvedValue({ ...desk, active: false });
  render(<StudyDeskContent />);
  const back = await screen.findByRole("link", { name: "Back to your roadmaps" });
  expect(back.getAttribute("href")).toBe("/forges");
});

it("proposes an exercise from the outcome when the skill has none", async () => {
  navigation.search = new URLSearchParams({ section: "practice" });
  vi.mocked(api.getStudyDesk).mockResolvedValue({
    ...desk,
    node: { ...desk.node, tasks: [], outcomes: ["Choose a chunk size"] },
  });
  render(<StudyDeskContent />);
  expect((await screen.findByTestId("study-own-exercise")).textContent).toContain(
    "Choose a chunk size",
  );
});

it("lets her delete evidence from before her first trail, and not discuss it", async () => {
  navigation.search = new URLSearchParams({ section: "evidence" });
  vi.mocked(api.listStudyEvidence).mockResolvedValue({
    evidence: [],
    previous: [{ id: "old", kind: "code", title: "", body: "old notes", updated_at: "", node_id: "x", sensitive: [] }],
  });
  vi.mocked(api.deleteStudyEvidence).mockResolvedValue();
  render(<StudyDeskContent />);
  expect((await screen.findByTestId("evidence-previous")).textContent).toContain("old notes");
  expect(screen.queryByRole("button", { name: "Discuss with the Tutor" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete evidence" }));
  await waitFor(() => expect(screen.queryByTestId("evidence-previous")).toBeNull());
  expect(api.deleteStudyEvidence).toHaveBeenCalledWith("old");
});

it("enters focus with F and leaves with Escape, but never while she writes", async () => {
  navigation.search = new URLSearchParams({ section: "evidence" });
  vi.mocked(api.getStudyDesk).mockResolvedValue({
    ...desk, position: { section: "evidence", reference_id: null, focus: false },
  });
  render(<StudyDeskContent />);
  const focused = () => document.documentElement.hasAttribute("data-study-focus");
  const draft = await screen.findByTestId("evidence-body");
  fireEvent.keyDown(draft, { key: "f" });
  expect(focused()).toBe(false);
  fireEvent.keyDown(document.body, { key: "f", ctrlKey: true });
  expect(focused()).toBe(false);
  fireEvent.keyDown(document.body, { key: "f" });
  await waitFor(() => expect(focused()).toBe(true));
  fireEvent.keyDown(draft, { key: "Escape" });
  expect(focused()).toBe(true);
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(focused()).toBe(false));
});

it("walks the four steps and moves the focus to the title of the next one", async () => {
  navigation.search = new URLSearchParams({ section: "practice" });
  render(<StudyDeskContent />);
  fireEvent.click(await screen.findByTestId("study-next"));
  await screen.findByTestId("study-concepts");
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  expect(screen.getByTestId("study-tab-concepts").getAttribute("aria-current")).toBe("step");
  fireEvent.click(screen.getByTestId("study-previous"));
  expect(await screen.findByTestId("study-practice")).toBeTruthy();
});

it("gives the sentence for her editor also when the skill has no tasks", async () => {
  navigation.search = new URLSearchParams({ section: "practice" });
  vi.mocked(api.getStudyDesk).mockResolvedValue({ ...desk, node: { ...desk.node, tasks: [] } });
  render(<StudyDeskContent />);
  expect((await screen.findByTestId("study-editor")).textContent).toContain('node_id "rag-chunking"');
});

it("says so when an activity could not be marked", async () => {
  navigation.search = new URLSearchParams({ section: "practice" });
  vi.mocked(api.patchRoadmapChecklist).mockRejectedValueOnce(new Error("down")).mockResolvedValue({
    nodes: [{ ...desk.node, tasks: [{ ...desk.node.tasks[0], done: true }] }],
  } as never);
  render(<StudyDeskContent />);
  fireEvent.click(await screen.findByTestId("study-done-t1"));
  expect((await screen.findByRole("alert")).textContent).toContain("could not be saved");
  fireEvent.click(screen.getByTestId("study-done-t1"));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

it("asks before editing throws an unsaved evidence away", async () => {
  navigation.search = new URLSearchParams({ section: "evidence" });
  vi.mocked(api.listStudyEvidence).mockResolvedValue({ previous: [], evidence: [
    { id: "e1", kind: "code", title: "Mine", body: "saved text", updated_at: "", node_id: "x", sensitive: [] },
  ] });
  render(<StudyDeskContent />);
  const body = async () => (await screen.findByTestId("evidence-body")) as HTMLTextAreaElement;
  await screen.findByText("Mine");
  fireEvent.change(await body(), { target: { value: "my notes" } });
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect((await body()).value).toBe("my notes");
  fireEvent.click(screen.getByRole("button", { name: "Keep writing" }));
  expect((await body()).value).toBe("my notes");
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard the draft" }));
  expect((await body()).value).toBe("saved text");

  // Nothing written since, so there is nothing to ask. While it saves, nothing can be typed.
  vi.mocked(api.saveStudyEvidence).mockReturnValue(new Promise(() => undefined));
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect(screen.queryByRole("button", { name: "Discard the draft" })).toBeNull();
  fireEvent.click(screen.getByTestId("evidence-save"));
  expect((await body()).closest("fieldset")?.disabled).toBe(true);
});
