// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import * as api from "@/lib/api-client";
import type { Conversation, TutorRunResponse } from "@/types/contracts";

import { AssistantDrawer, type AssistantRole } from "./AssistantDrawer";

vi.mock("@/lib/api-client", () => ({
  deleteConversations: vi.fn(),
  dismissMentorSuggestion: vi.fn(),
  getMentorContext: vi.fn(),
  getMentorConversation: vi.fn(),
  getTutorConversation: vi.fn(),
  leaveAssessment: vi.fn(),
  listStudyEvidence: vi.fn(),
  sendMentorMessage: vi.fn(),
  sendTutorMessage: vi.fn(),
}));

const review = {
  key: "review:b:1",
  node_id: "b",
  node_title: "Chunking",
  score: 55,
  attempted_at: "2026-12-20T10:00:00Z",
  gaps: ["overlap"],
};

const answer = (reply: string): TutorRunResponse => ({
  run_id: "run",
  status: "completed",
  conversation_id: "tutor.trail.a",
  tutor: { reply, help: "hint", references: [], used_concepts: [] },
});

beforeEach(() => {
  vi.mocked(api.getTutorConversation).mockResolvedValue({ messages: [], paused_by: null });
  vi.mocked(api.getMentorConversation).mockResolvedValue({ messages: [], paused_by: null });
  vi.mocked(api.listStudyEvidence).mockResolvedValue({ evidence: [], previous: [] });
  vi.mocked(api.getMentorContext).mockResolvedValue({
    roadmap_title: "RAG",
    next_title: "Retrieval",
    recent_gaps: [],
    recent_strengths: [],
    validation_count: 1,
    suggestions: [review],
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const onClose = vi.fn();

function drawer(role: AssistantRole, node = "a", evidenceId: string | null = null) {
  return (
    <AssistantDrawer
      role={role}
      onRole={vi.fn()}
      onClose={onClose}
      node={{ node_id: node, title: `Node ${node}` }}
      roadmapId="trail"
      roadmapTitle="RAG"
      evidenceId={evidenceId}
    />
  );
}

async function type(text: string) {
  const input = await screen.findByTestId("assistant-input");
  fireEvent.change(input, { target: { value: text } });
  await waitFor(() =>
    expect((screen.getByTestId("assistant-send") as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(screen.getByTestId("assistant-send"));
}

it("opens the conversation the server kept for this Node", async () => {
  vi.mocked(api.getTutorConversation).mockResolvedValue({
    messages: [
      { role: "user", content: "earlier question" },
      { role: "assistant", content: "earlier answer" },
    ],
  });
  render(drawer("tutor"));
  expect(await screen.findByText("earlier answer")).toBeTruthy();
  expect(api.getTutorConversation).toHaveBeenCalledWith("a", "trail");
});

it("sends a hint request unless she picks another level, one message at a time", async () => {
  vi.mocked(api.sendTutorMessage).mockResolvedValue(answer("ok"));
  render(drawer("tutor"));
  await type("first");
  await screen.findByText("ok");
  fireEvent.click(screen.getByTestId("assistant-help-solution"));
  await type("second");
  await waitFor(() => expect(api.sendTutorMessage).toHaveBeenCalledTimes(2));
  const levels = vi.mocked(api.sendTutorMessage).mock.calls.map(([payload]) => payload.help);
  expect(levels).toEqual(["hint", "solution"]);
  await waitFor(() =>
    expect((screen.getByTestId("assistant-help-hint") as HTMLInputElement).checked).toBe(true),
  );
});

it("sends only the evidence she ticked", async () => {
  vi.mocked(api.sendTutorMessage).mockResolvedValue(answer("ok"));
  vi.mocked(api.listStudyEvidence).mockResolvedValue({ previous: [], evidence: [
    { id: "e1", kind: "code", title: "Mine", body: "x", updated_at: "", node_id: "a", sensitive: [{ kind: "secret", text: "sk-123" }] },
    { id: "e2", kind: "code", title: "Other", body: "y", updated_at: "", node_id: "a", sensitive: [] },
  ] });
  const { rerender } = render(drawer("tutor"));
  await screen.findByText("Mine");
  await type("plain");
  await screen.findByText("ok");
  expect(vi.mocked(api.sendTutorMessage).mock.calls[0][0].evidence_ids).toEqual([]);

  rerender(drawer("tutor", "a", "e1"));
  await type("look at it");
  await waitFor(() => expect(api.sendTutorMessage).toHaveBeenCalledTimes(2));
  expect(vi.mocked(api.sendTutorMessage).mock.calls[1][0].evidence_ids).toEqual(["e1"]);
});

it("hides what looks sensitive unless she says otherwise, each time she ticks it", async () => {
  vi.mocked(api.sendTutorMessage).mockResolvedValue(answer("ok"));
  vi.mocked(api.listStudyEvidence).mockResolvedValue({ previous: [], evidence: [
    { id: "e1", kind: "code", title: "Mine", body: "x", updated_at: "", node_id: "a", sensitive: [{ kind: "secret", text: "sk-123" }] },
  ] });
  render(drawer("tutor", "a", "e1"));
  const notice = await screen.findByTestId("sensitive-notice");
  expect(notice.textContent).toContain("sk-123");
  await type("one");
  await waitFor(() => expect(api.sendTutorMessage).toHaveBeenCalledTimes(1));
  await screen.findByText("ok");
  const pick = screen.getByRole<HTMLInputElement>("checkbox", { name: "Mine" });
  expect(pick.checked).toBe(false);
  fireEvent.click(pick);
  const reveal = () => screen.getByRole<HTMLInputElement>("checkbox", { name: /Do not hide/ });
  fireEvent.click(reveal());
  await type("two");
  await waitFor(() => expect(api.sendTutorMessage).toHaveBeenCalledTimes(2));
  expect(vi.mocked(api.sendTutorMessage).mock.calls.map(([body]) => body.reveal_ids)).toEqual([
    [], ["e1"],
  ]);
  expect(pick.checked).toBe(false);
  fireEvent.click(pick);
  expect(reveal().checked).toBe(false);
});

it("deletes the conversation after asking, and keeps it on screen when that fails", async () => {
  vi.mocked(api.sendTutorMessage).mockResolvedValue(answer("a reply"));
  vi.mocked(api.deleteConversations).mockRejectedValueOnce(new Error("down")).mockResolvedValue();
  render(drawer("tutor"));
  await type("question");
  await screen.findByText("a reply");
  const remove = async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Delete this conversation" }));
    expect(screen.getByRole("group", { name: /The AI stops remembering it/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete conversation" }));
  };
  // Escape closes the question, not the panel with her draft.
  fireEvent.click(await screen.findByRole("button", { name: "Delete this conversation" }));
  fireEvent.keyDown(screen.getByRole("button", { name: "Cancel" }), { key: "Escape" });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Delete this conversation" }),
  );
  expect(onClose).not.toHaveBeenCalled();

  await remove();
  expect((await screen.findByRole("alert")).textContent).toContain("was not deleted");
  expect(screen.getByText("a reply")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete conversation" }));
  await waitFor(() => expect(screen.queryByText("a reply")).toBeNull());
  expect(api.deleteConversations).toHaveBeenLastCalledWith("tutor.trail.a");
  expect(screen.queryByRole("button", { name: "Delete this conversation" })).toBeNull();
});

it("keeps the question when it could not be sent", async () => {
  vi.mocked(api.sendTutorMessage).mockRejectedValue(new Error("down"));
  render(drawer("tutor"));
  await type("my question");
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect((screen.getByTestId("assistant-input") as HTMLInputElement).value).toBe("my question");
});

it("drops what arrives late for another Node", async () => {
  let finishLoad!: (value: Conversation) => void;
  let finishReply!: (value: TutorRunResponse) => void;
  vi.mocked(api.sendTutorMessage).mockReturnValue(
    new Promise((resolve) => {
      finishReply = resolve;
    }),
  );
  const { rerender } = render(drawer("tutor", "a"));
  await type("question about a");
  vi.mocked(api.getTutorConversation).mockReturnValueOnce(
    new Promise((resolve) => {
      finishLoad = resolve;
    }),
  );
  rerender(drawer("tutor", "b"));
  rerender(drawer("tutor", "c"));
  await act(async () => {
    finishReply(answer("late answer"));
    finishLoad({ messages: [{ role: "user", content: "from b" }] });
  });
  expect(screen.queryByText("late answer")).toBeNull();
  expect(screen.queryByText("from b")).toBeNull();
  expect(screen.queryByText("question about a")).toBeNull();
});

it("explains the pause of an official assessment and lets her leave it", async () => {
  const paused = {
    roadmap_id: "other", node_id: "b", node_title: "Chunking", modality: "interview" as const, opened_at: "",
  };
  vi.mocked(api.getTutorConversation).mockResolvedValueOnce({ messages: [], paused_by: paused });
  vi.mocked(api.leaveAssessment).mockResolvedValue();
  render(drawer("tutor"));
  const notice = await screen.findByTestId("assistant-paused");
  expect(notice.textContent).toContain("Chunking");
  expect(screen.queryByTestId("assistant-input")).toBeNull();
  expect(screen.getByRole("link", { name: "Back to the assessment" }).getAttribute("href")).toBe(
    "/validate?node=b&roadmap=other&mode=interview",
  );
  fireEvent.click(screen.getByRole("button", { name: "Leave without handing in" }));
  expect(await screen.findByTestId("assistant-input")).toBeTruthy();
  expect(api.leaveAssessment).toHaveBeenCalledWith("b", "interview", "other");
});

it("shows why the Mentor suggests a review and lets her ignore it", async () => {
  vi.mocked(api.dismissMentorSuggestion).mockResolvedValue();
  render(drawer("mentor"));
  const card = await screen.findByTestId("mentor-suggestion");
  expect(card.textContent).toContain("55/100");
  expect(card.textContent).toContain("overlap");
  fireEvent.click(screen.getByRole("button", { name: "Ignore" }));
  await waitFor(() => expect(screen.queryByTestId("mentor-suggestion")).toBeNull());
  expect(api.dismissMentorSuggestion).toHaveBeenCalledWith("review:b:1", "trail");
});

it("keeps the new messages when an older read of the conversation arrives late", async () => {
  const late: Array<(value: Conversation) => void> = [];
  vi.mocked(api.getTutorConversation).mockResolvedValueOnce({ messages: [] });
  vi.mocked(api.getTutorConversation).mockImplementation(
    () => new Promise((resolve) => late.push(resolve)),
  );
  vi.mocked(api.sendTutorMessage)
    .mockRejectedValueOnce(new Error("down"))
    .mockResolvedValue(answer("the answer"));
  render(drawer("tutor"));
  await type("question"); // Fails, and reads the conversation again.
  await screen.findByRole("alert");
  await type("question");
  await screen.findByText("the answer");
  await act(async () => late.forEach((resolve) => resolve({ messages: [] })));
  expect(screen.getByText("the answer")).toBeTruthy();
});

it("reads the evidence again when a message is refused, because it may have changed", async () => {
  vi.mocked(api.sendTutorMessage).mockRejectedValueOnce(new Error("changed"));
  render(drawer("tutor"));
  await waitFor(() => expect(api.listStudyEvidence).toHaveBeenCalledTimes(1));
  await type("one");
  await waitFor(() => expect(api.listStudyEvidence).toHaveBeenCalledTimes(2));
});

it("sits beside the page without taking it over, and Escape closes it only from inside", async () => {
  onClose.mockReset();
  render(
    <AssistantDrawer docked role="tutor" onRole={vi.fn()} onClose={onClose} node={{ node_id: "a", title: "A" }} />,
  );
  const panel = await screen.findByRole("complementary", { name: "Assistant" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByTestId("assistant-backdrop")).toBeNull();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.keyDown(panel, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("gives back a question that failed only when she wrote nothing after it", async () => {
  let fail!: (reason: Error) => void;
  vi.mocked(api.sendTutorMessage).mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  render(drawer("tutor"));
  await type("first question");
  const input = screen.getByTestId("assistant-input") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "the next one" } });
  await act(async () => fail(new Error("down")));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(input.value).toBe("the next one");
});

it("keeps what she was writing in each conversation, also after closing", async () => {
  const { rerender, unmount } = render(drawer("tutor", "a"));
  const input = async () => (await screen.findByTestId("assistant-input")) as HTMLInputElement;
  fireEvent.change(await input(), { target: { value: "about a" } });
  rerender(drawer("tutor", "b"));
  expect((await input()).value).toBe("");
  rerender(drawer("mentor", "a"));
  expect((await input()).value).toBe("");
  unmount();
  render(drawer("tutor", "a"));
  expect((await input()).value).toBe("about a");
  expect(window.sessionStorage.length).toBe(0);
});

it("gives no Mentor suggestion while an assessment is open", async () => {
  const paused = {
    roadmap_id: "trail", node_id: "b", node_title: "Chunking", modality: "interview" as const, opened_at: "",
  };
  vi.mocked(api.getMentorConversation).mockResolvedValueOnce({ messages: [], paused_by: paused });
  vi.mocked(api.leaveAssessment).mockResolvedValue();
  render(drawer("mentor"));
  await screen.findByTestId("assistant-paused");
  expect(api.getMentorContext).not.toHaveBeenCalled();
  expect(screen.queryByText(/Retrieval/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Leave without handing in" }));
  expect(await screen.findByTestId("mentor-suggestion")).toBeTruthy();
});

it("holds the page behind it while it covers it", async () => {
  const page = (role: AssistantRole | null) => (
    <div>
      <nav data-testid="behind">page</nav>
      <main><p data-testid="beside">text</p>
        <AssistantDrawer role={role} onRole={vi.fn()} onClose={onClose} node={{ node_id: "a", title: "A" }} />
      </main>
    </div>
  );
  const { rerender } = render(page("tutor"));
  await screen.findByTestId("assistant-input");
  for (const id of ["behind", "beside"]) expect(screen.getByTestId(id).hasAttribute("inert")).toBe(true);
  expect(screen.getByTestId("assistant-drawer").closest("[inert]")).toBeNull();
  expect(screen.getByTestId("assistant-backdrop").closest("[inert]")).toBeNull();
  rerender(page(null));
  for (const id of ["behind", "beside"]) expect(screen.getByTestId(id).hasAttribute("inert")).toBe(false);
});
