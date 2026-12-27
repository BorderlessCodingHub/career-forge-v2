// @vitest-environment jsdom

import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import * as api from "@/lib/api-client";
import { beginDiagnosis, getCvAttachment, setCvAttachment } from "@/lib/onboarding-session";

import { useDiagnosisInterview } from "./useDiagnosisInterview";

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router };
});
vi.mock("@/lib/api-client", () => ({
  getDiagnosisInterviewSession: vi.fn(),
  streamDiagnosisInterviewStart: vi.fn(),
  streamDiagnosisInterviewTurn: vi.fn(),
}));

const cv = { filename: "cv.pdf", size: 1, mimeType: "application/pdf", dataBase64: "x" };

beforeEach(() => {
  sessionStorage.clear();
  beginDiagnosis({
    goalId: "rag-engineer", motivation: "Build an assistant for my team.",
    yearsXp: "1-3", weeklyHours: 5, mode: "personalized",
  });
  setCvAttachment(cv);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("keeps the résumé when the interview could not start, so the next try sends it", async () => {
  vi.mocked(api.streamDiagnosisInterviewStart).mockRejectedValue(new Error("offline"));
  const { result } = renderHook(() => useDiagnosisInterview());
  await waitFor(() => expect(result.current.error).toBeTruthy());
  expect(getCvAttachment()).toEqual(cv);
});

it("drops the résumé once the server has read it", async () => {
  vi.mocked(api.streamDiagnosisInterviewStart).mockResolvedValue({
    session_id: "s", status: "asking", questions: [], mapping_progress: [], round_count: 1,
  } as never);
  renderHook(() => useDiagnosisInterview());
  await waitFor(() => expect(getCvAttachment()).toBeNull());
});
