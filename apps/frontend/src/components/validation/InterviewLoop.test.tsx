// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "@/lib/api-client";

import { AssessmentChooser } from "./AssessmentChooser";
import { InterviewLoop } from "./InterviewLoop";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api-client", () => ({
  AttemptEndedError: class AttemptEndedError extends Error {},
  getStudyDesk: vi.fn(),
  getTutorConversation: vi.fn(async () => ({ messages: [] })),
  listStudyEvidence: vi.fn(async () => ({ evidence: [], previous: [] })),
  getMockInterviewQuestions: vi.fn(),
  getValidationQuestions: vi.fn(),
  leaveAssessment: vi.fn(),
  submitMockInterview: vi.fn(),
  submitValidation: vi.fn(),
}));

const question = (n: number) => ({
  id: `q${n}`,
  index: n,
  label: "concept",
  prompt: `Prompt ${n}`,
  rubric_criterion: `Criterion ${n}`,
});

const official = {
  attempt_id: "attempt-1",
  node_id: "http",
  node_title: "HTTP",
  node_icon: "code",
  roadmap_id: "trail-1",
  modality: "interview" as const,
  pass_threshold: 70,
  questions: [question(1), question(2), question(3)],
};

const graded = {
  run_id: "r",
  status: "completed",
  events: [],
  node_id: "http",
  node_status: "aprovado",
  mastery_score: 90,
  review_recommended: true,
  validation: {
    score: 55,
    status: "revisar" as const,
    criteria: [
      { criterion: "Criterion 1", score: 80, feedback: "Clear" },
      { criterion: "Criterion 2", score: 50, feedback: "" },
      { criterion: "Criterion 3", score: 35, feedback: "No example" },
    ],
    strengths: [],
    gaps: [],
    next_action: "Practice",
    mentor_summary: "",
  },
};

async function answerAll(text: string) {
  for (const n of [1, 2, 3]) {
    await screen.findByText(`Prompt ${n}`);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
    fireEvent.click(screen.getByTestId("validation-submit"));
  }
}

beforeEach(() => {
  vi.mocked(api.getValidationQuestions).mockResolvedValue(official);
  vi.mocked(api.submitValidation).mockResolvedValue(graded);
  vi.mocked(api.getStudyDesk).mockResolvedValue({ roadmap_id: "trail-1", active: true, node: { title: "HTTP" } } as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("choosing an assessment", () => {
  const desk = (completed: number, paused_by: unknown = null) =>
    ({
      roadmap_id: "trail-1",
      node: { title: "HTTP", status: "em_estudo", checklist_completed: completed, checklist_total: 2 },
      paused_by,
    }) as never;

  it("says which attempts count before one starts", () => {
    vi.mocked(api.getStudyDesk).mockRejectedValue(new Error("down"));
    render(<AssessmentChooser nodeId="http" roadmapId="trail-1" />);
    expect(screen.getByTestId("assessment-practice").textContent).toContain("does not count");
    for (const mode of ["interview", "challenge"]) {
      const link = screen.getByTestId(`assessment-${mode}`);
      expect(link.textContent).toContain("Counts toward mastery");
      expect(link.getAttribute("href")).toBe(`/validate?node=http&roadmap=trail-1&mode=${mode}`);
    }
  });

  it("suggests practice before the study, the interview after it, and the challenge with work to show", async () => {
    const suggested = async (mode: string) =>
      vi.waitFor(() =>
        expect(screen.getByTestId(`assessment-${mode}`).textContent).toContain("Studio suggestion"),
      );
    vi.mocked(api.getStudyDesk).mockResolvedValue(desk(0));
    render(<AssessmentChooser nodeId="http" />);
    await suggested("practice");
    cleanup();
    vi.mocked(api.getStudyDesk).mockResolvedValue(desk(2));
    render(<AssessmentChooser nodeId="http" />);
    await suggested("interview");
    cleanup();
    vi.mocked(api.listStudyEvidence).mockResolvedValueOnce({ evidence: [{}], previous: [] } as never);
    render(<AssessmentChooser nodeId="http" />);
    await suggested("challenge");
  });

  it("offers to resume only an attempt open on this skill and this roadmap", async () => {
    const paused = { node_id: "http", node_title: "HTTP", modality: "challenge", opened_at: "" };
    vi.mocked(api.getStudyDesk).mockResolvedValue(desk(0, { ...paused, roadmap_id: "trail-1" }));
    render(<AssessmentChooser nodeId="http" />);
    expect(await screen.findByText("Resume attempt")).toBeTruthy();
    cleanup();
    vi.mocked(api.getStudyDesk).mockResolvedValue(desk(0, { ...paused, roadmap_id: "other" }));
    render(<AssessmentChooser nodeId="http" />);
    await screen.findByText("Studio suggestion");
    expect(screen.queryByText("Resume attempt")).toBeNull();
  });
});

describe("official assessment", () => {
  it("shows the cutoff and the criterion before the answer", async () => {
    render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
    await screen.findByText("Prompt 1");
    expect(screen.getByTestId("assessment-cutoff").textContent).toContain("70 out of 100");
    expect(screen.getByTestId("question-criterion").textContent).toContain("Criterion 1");
  });

  it("sends the answers as typed, to the trail where the attempt started", async () => {
    render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
    await answerAll("curl -i /Users");
    await screen.findByTestId("result-criteria");
    expect(vi.mocked(api.submitValidation).mock.calls[0][0]).toMatchObject({
      modality: "interview",
      roadmap_id: "trail-1",
      answers: [1, 2, 3].map((n) => ({ question_id: `q${n}`, answer: "curl -i /Users" })),
    });
  });

  it("breaks the grade down and keeps the mastery after a weaker attempt", async () => {
    render(<InterviewLoop nodeId="http" mode="interview" />);
    await answerAll("a long enough answer");
    const criteria = await screen.findByTestId("result-criteria");
    for (const score of ["80/100", "50/100", "35/100"]) {
      expect(criteria.textContent).toContain(score);
    }
    expect(screen.getByTestId("result-meaning").textContent).toContain("stays validated at 90/100");
  });

  it("goes back to an answer without losing either one", async () => {
    render(<InterviewLoop nodeId="http" mode="interview" />);
    await screen.findByText("Prompt 1");
    const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");
    fireEvent.change(box(), { target: { value: "the first answer" } });
    fireEvent.click(screen.getByTestId("validation-submit"));
    fireEvent.change(box(), { target: { value: "half of the" } });
    fireEvent.click(screen.getByTestId("assessment-previous"));
    expect(box().value).toBe("the first answer");
    fireEvent.click(screen.getByTestId("validation-submit"));
    expect(box().value).toBe("half of the");
  });

  it("asks before leaving throws written answers away", async () => {
    vi.mocked(api.leaveAssessment).mockResolvedValue();
    render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
    await screen.findByText("Prompt 1");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "something" } });
    fireEvent.click(screen.getByTestId("assessment-leave"));
    expect(api.leaveAssessment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Leave the attempt" }));
    await vi.waitFor(() => expect(api.leaveAssessment).toHaveBeenCalledTimes(1));
  });

  it("keeps the answers when grading fails", async () => {
    vi.mocked(api.submitValidation).mockRejectedValue(new Error("Not recorded"));
    render(<InterviewLoop nodeId="http" mode="interview" />);
    await answerAll("a long enough answer");
    await screen.findByText("Not recorded");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "a long enough answer",
    );
  });

  it("lets a challenge answer have line breaks", async () => {
    render(<InterviewLoop nodeId="http" mode="challenge" />);
    await screen.findByText("Prompt 1");
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "first line of code" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.getByText("Prompt 1")).toBeTruthy();
  });
});

describe("mock interview", () => {
  it("never reads as an approval", async () => {
    vi.mocked(api.getMockInterviewQuestions).mockResolvedValue({
      node_id: "http",
      node_title: "HTTP",
      node_icon: "code",
      session_id: "s",
      total_questions: 1,
      questions: [
        {
          ...question(1),
          phase: "base",
          options: [
            { letter: "A", text: "Right" },
            { letter: "B", text: "Wrong" },
          ],
        },
      ],
    });
    vi.mocked(api.submitMockInterview).mockResolvedValue({
      ...graded,
      validation: { ...graded.validation, score: 100, status: "aprovado", criteria: [] },
    });
    render(<InterviewLoop nodeId="http" mode="practice" />);
    fireEvent.click(await screen.findByText("Right"));
    fireEvent.click(screen.getByTestId("mock-interview-submit"));
    expect((await screen.findByTestId("result-meaning")).textContent).toContain(
      "did not change",
    );
    expect(screen.queryByText("Skill validated")).toBeNull();
    expect(document.documentElement.hasAttribute("data-studio-immersive")).toBe(false);
    expect(screen.queryByTestId("view-adaptive-roadmap")).toBeNull();
  });
});

it("says the assistants are paused, and leaving ends the attempt", async () => {
  vi.mocked(api.leaveAssessment).mockResolvedValue();
  render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
  await screen.findByText("Prompt 1");
  expect(screen.getByTestId("assessment-assistance").textContent).toContain("paused");
  fireEvent.click(screen.getByTestId("assessment-leave"));
  await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith("/roadmap?node=http"));
  expect(api.leaveAssessment).toHaveBeenCalledWith("http", "interview", "trail-1");
  expect(api.submitValidation).not.toHaveBeenCalled();
});

it("keeps her answers when the attempt has ended and hands them in on a new one", async () => {
  vi.mocked(api.submitValidation).mockRejectedValueOnce(new api.AttemptEndedError());
  render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
  await answerAll("a complete enough answer");
  const reopen = await screen.findByTestId("assessment-reopen");
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
    "a complete enough answer",
  );

  vi.mocked(api.getValidationQuestions).mockResolvedValue({ ...official, attempt_id: "attempt-2" });
  fireEvent.click(reopen);
  await vi.waitFor(() => expect(screen.queryByTestId("assessment-reopen")).toBeNull());
  expect(screen.queryByTestId("assessment-assistant")).toBeNull();
  fireEvent.click(screen.getByTestId("validation-submit"));
  await screen.findByTestId("assessment-assistant");
  const ids = vi.mocked(api.submitValidation).mock.calls.map(([body]) => body.attempt_id);
  expect(ids).toEqual(["attempt-1", "attempt-2"]);
});

it("has the Tutor at hand during the mock interview", async () => {
  vi.mocked(api.getMockInterviewQuestions).mockResolvedValue({
    node_id: "http", node_title: "HTTP", node_icon: "code", questions: [],
  } as never);
  render(<InterviewLoop nodeId="http" mode="practice" />);
  fireEvent.click(await screen.findByTestId("assessment-assistant"));
  expect(await screen.findByTestId("assistant-drawer")).toBeTruthy();
});

describe("on a roadmap that is not the active one", () => {
  beforeEach(() => {
    vi.mocked(api.getStudyDesk).mockResolvedValue({
      roadmap_id: "trail-1", active: false, node: { title: "HTTP", status: "em_estudo" },
    } as never);
  });

  it("does not lead to the map of the active one", async () => {
    render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
    await answerAll("a long enough answer");
    await screen.findByTestId("result-criteria");
    await vi.waitFor(() =>
      expect(screen.getByRole("link", { name: "Back to your roadmaps" }).getAttribute("href")).toBe("/forges"),
    );
    const paths = screen.getAllByRole("link").map((link) => link.getAttribute("href") ?? "");
    expect(paths.filter((path) => path.startsWith("/roadmap"))).toEqual([]);
  });

  it("leaves to the list of roadmaps", async () => {
    vi.mocked(api.leaveAssessment).mockResolvedValue();
    render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
    await screen.findByText("Prompt 1");
    fireEvent.click(screen.getByTestId("assessment-leave"));
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith("/forges"));
  });

  it("goes back from the choice to the list when the skill is blocked", async () => {
    vi.mocked(api.getStudyDesk).mockResolvedValue({
      roadmap_id: "trail-1", active: false, node: { title: "HTTP", status: "bloqueado" },
    } as never);
    render(<AssessmentChooser nodeId="http" roadmapId="trail-1" />);
    const back = await screen.findByRole("link", { name: "Back to your roadmaps" });
    expect(back.getAttribute("href")).toBe("/forges");
  });
});

it("does not bring the finished interview back when the next one fails to load", async () => {
  render(<InterviewLoop nodeId="http" mode="interview" />);
  await answerAll("a long enough answer");
  await screen.findByTestId("result-criteria");
  vi.mocked(api.getValidationQuestions).mockRejectedValueOnce(new Error("down"));
  fireEvent.click(screen.getByRole("button", { name: /Try again|attempt/i }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Prompt 3")).toBeNull();
  fireEvent.click(screen.getByTestId("assessment-reload"));
  expect(await screen.findByText("Prompt 1")).toBeTruthy();
});

it("ends an attempt that opens after she left", async () => {
  vi.mocked(api.leaveAssessment).mockResolvedValue();
  let open!: (value: typeof official) => void;
  vi.mocked(api.getValidationQuestions).mockReturnValueOnce(new Promise((resolve) => { open = resolve; }));
  render(<InterviewLoop nodeId="http" mode="interview" roadmapId="trail-1" />);
  fireEvent.click(screen.getByTestId("assessment-leave"));
  await vi.waitFor(() => expect(router.push).toHaveBeenCalled());
  expect(api.leaveAssessment).not.toHaveBeenCalled();
  open(official);
  await vi.waitFor(() => expect(api.leaveAssessment).toHaveBeenCalledWith("http", "interview", "trail-1"));
});

it("has one filled button at a time while it asks before leaving", async () => {
  render(<InterviewLoop nodeId="http" mode="interview" />);
  await screen.findByText("Prompt 1");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "something long" } });
  fireEvent.click(screen.getByTestId("assessment-leave"));
  expect(document.querySelectorAll('[data-button="primary"]')).toHaveLength(1);
});
