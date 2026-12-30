// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { setCvSignals, setMotivation, setSelectedGoal, setStoredDiagnosis } from "@/lib/onboarding-session";

import { EditableDiagnosis } from "./EditableDiagnosis";

const api = vi.hoisted(() => ({
  confirmDiagnosis: vi.fn().mockResolvedValue({}),
  startForgeRunFromProfile: vi.fn().mockResolvedValue({ run_id: "run" }),
}));
vi.mock("@/lib/api-client", () => api);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

it("keeps only the résumé details she left, and never sends the file", async () => {
  setSelectedGoal("rag");
  setMotivation("m");
  setStoredDiagnosis({
    profile: { label: "Junior", track_id: "rag" },
    strengths: ["a"], gaps: ["b"], starting_priorities: ["c"], estimated_mastery: {},
  });
  setCvSignals({
    skills: ["Python", "Excel"], roles: [], years_hint: null, education: [], evidence_snippets: [],
  });
  render(<EditableDiagnosis />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Excel" }));
  fireEvent.click(screen.getByTestId("generate-roadmap"));
  await waitFor(() => expect(api.confirmDiagnosis).toHaveBeenCalledTimes(1));
  const sent = api.confirmDiagnosis.mock.calls[0][0];
  expect(sent.cv_signals.skills).toEqual(["Python"]);
  expect(sent).not.toHaveProperty("cv");
});

it("sends the objective, experience and hours she corrected", async () => {
  api.confirmDiagnosis.mockClear();
  setSelectedGoal("rag-engineer");
  setMotivation("Build an assistant.");
  setStoredDiagnosis({
    profile: { label: "Junior", track_id: "rag" },
    strengths: ["a"], gaps: ["b"], starting_priorities: ["c"], estimated_mastery: {},
  });
  render(<EditableDiagnosis />);
  fireEvent.change(await screen.findByLabelText("Objective"), {
    target: { value: "Build an assistant over contracts." },
  });
  fireEvent.change(screen.getByLabelText("Experience"), { target: { value: "3-5" } });
  fireEvent.change(screen.getByLabelText(/^Hours per week/), { target: { value: "8" } });
  fireEvent.click(screen.getByTestId("generate-roadmap"));
  await waitFor(() => expect(api.confirmDiagnosis).toHaveBeenCalledTimes(1));
  expect(api.confirmDiagnosis.mock.calls[0][0]).toMatchObject({
    motivation: "Build an assistant over contracts.",
    years_xp: "3-5",
    weekly_hours: 8,
  });
});

it("does not send a profile without a strength or a gap", async () => {
  api.confirmDiagnosis.mockClear();
  setSelectedGoal("rag-engineer");
  setMotivation("Build an assistant.");
  setStoredDiagnosis({
    profile: { label: "Junior", track_id: "rag" },
    strengths: ["Python"], gaps: ["b"], starting_priorities: ["c"], estimated_mastery: {},
  });
  render(<EditableDiagnosis />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Python" }));
  fireEvent.click(screen.getByTestId("generate-roadmap"));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Keep at least one strength and one gap.",
  );
  expect(api.confirmDiagnosis).not.toHaveBeenCalled();
});
