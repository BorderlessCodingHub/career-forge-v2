// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getAnswers,
  getDiagnosisMode,
  getDiagnosisSessionId,
  getStoredDiagnosis,
  getWeeklyHours,
  setAnswers,
  setDiagnosisSessionId,
  setStoredDiagnosis,
} from "@/lib/onboarding-session";

import { GoalPicker } from "./GoalPicker";

const { push, replace, summary } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), summary: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { push, replace };
  return { useRouter: () => router };
});
vi.mock("@/lib/api-client", () => ({ getBillingSummary: summary }));

beforeEach(() => {
  sessionStorage.clear();
  summary.mockResolvedValue({ can_create: true });
});

afterEach(() => {
  cleanup();
  push.mockClear();
  replace.mockClear();
  summary.mockClear();
});

function open() {
  render(<GoalPicker />);
  fireEvent.click(screen.getByTestId("bench-create"));
}

function fill({ hours }: { hours?: string } = {}) {
  fireEvent.change(screen.getByLabelText(/^What do you want to be able to do/), {
    target: { value: "Build an assistant over the team documents." },
  });
  fireEvent.change(screen.getByLabelText("Experience"), { target: { value: "1-3" } });
  if (hours) fireEvent.change(screen.getByLabelText(/^Hours per week/), { target: { value: hours } });
}

describe("bench", () => {
  it("changes the readings with the dial, says it is an example, and keeps nothing", () => {
    render(<GoalPicker />);
    expect(screen.getByRole("status").textContent).toContain("First test");
    fireEvent.click(screen.getByRole("button", { name: "3" }));
    expect(screen.getByRole("status").textContent).toContain("Ideal setting");
    expect(screen.getByText("67%")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Turn the dial/ }));
    expect(screen.getByRole("status").textContent).toContain("Keep adjusting");
    expect(screen.getByText(/gives no grade/)).toBeTruthy();
    expect(sessionStorage.length).toBe(0);
  });

  it("carries only the specialization to the form", () => {
    render(<GoalPicker />);
    fireEvent.click(screen.getByTestId("goal-fine-tuning"));
    fireEvent.click(screen.getByRole("button", { name: "Skip the challenge" }));
    expect(document.activeElement?.textContent).toBe("Your starting point");
    expect(screen.getByText("Fine-tuning & alignment", { exact: false })).toBeTruthy();
  });
});

describe("goal and diagnosis choice", () => {
  it("asks for the hours in Express and says what is missing", () => {
    open();
    fireEvent.click(screen.getByTestId("mode-express"));
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Propose my profile" }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Hours per week").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(screen.getByLabelText("Hours per week"));

    fill({ hours: "6" });
    fireEvent.click(screen.getByRole("button", { name: "Propose my profile" }));
    expect(push).toHaveBeenCalledWith("/onboarding");
    expect(getDiagnosisMode()).toBe("express");
    expect(getWeeklyHours()).toBe(6);
  });

  it("keeps the interview without hours", () => {
    open();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(push).toHaveBeenCalledWith("/onboarding");
    expect(getDiagnosisMode()).toBe("personalized");
  });

  it("starts over when the intake changed, and goes on when it did not", () => {
    open();
    fill({ hours: "6" });
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));

    setDiagnosisSessionId("open-interview");
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(getDiagnosisSessionId()).toBe("open-interview");

    setAnswers({ q: "an answer" });
    fireEvent.click(screen.getByRole("button", { name: "Bench" }));
    fireEvent.click(screen.getByTestId("goal-llm-evals"));
    fireEvent.click(screen.getByRole("button", { name: "Skip the challenge" }));
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(getDiagnosisSessionId()).toBeNull();
    expect(getAnswers()).toEqual({});
  });

  it("does not show an old finished profile as the new one", () => {
    open();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    setStoredDiagnosis({ profile: { label: "Old", track_id: "x" } } as never);
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(getStoredDiagnosis()).toBeNull();
  });
});

describe("quota", () => {
  it("shows the subscription before the form when no new roadmap is allowed", async () => {
    summary.mockResolvedValue({ can_create: false });
    render(<GoalPicker />);
    expect(summary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("bench-create"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/account/subscription"));
  });

  it("leaves the form open when the plan does not load", async () => {
    summary.mockRejectedValue(new Error("down"));
    render(<GoalPicker startAt="form" chosenGoal="fine-tuning" />);
    await waitFor(() => expect(summary).toHaveBeenCalled());
    expect(screen.getByText("Fine-tuning & alignment", { exact: false })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});
