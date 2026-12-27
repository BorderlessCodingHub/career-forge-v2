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
