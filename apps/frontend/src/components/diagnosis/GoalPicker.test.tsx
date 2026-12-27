// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => sessionStorage.clear());

afterEach(() => {
  cleanup();
  push.mockClear();
});

function fill({ hours }: { hours?: string } = {}) {
  fireEvent.change(screen.getByLabelText(/^What do you want to be able to do/), {
    target: { value: "Build an assistant over the team documents." },
  });
  fireEvent.change(screen.getByLabelText("Experience"), { target: { value: "1-3" } });
  if (hours) fireEvent.change(screen.getByLabelText(/^Hours per week/), { target: { value: hours } });
}

describe("goal and diagnosis choice", () => {
  it("asks for the hours in Express and says what is missing", () => {
    render(<GoalPicker />);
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
    render(<GoalPicker />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(push).toHaveBeenCalledWith("/onboarding");
    expect(getDiagnosisMode()).toBe("personalized");
  });

  it("starts over when the intake changed, and goes on when it did not", () => {
    render(<GoalPicker />);
    fill({ hours: "6" });
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));

    setDiagnosisSessionId("open-interview");
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(getDiagnosisSessionId()).toBe("open-interview");

    setAnswers({ q: "an answer" });
    fireEvent.click(screen.getByTestId("goal-llm-evals"));
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(getDiagnosisSessionId()).toBeNull();
    expect(getAnswers()).toEqual({});
  });

  it("does not show an old finished profile as the new one", () => {
    render(<GoalPicker />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    setStoredDiagnosis({ profile: { label: "Old", track_id: "x" } } as never);
    fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    expect(getStoredDiagnosis()).toBeNull();
  });
});
