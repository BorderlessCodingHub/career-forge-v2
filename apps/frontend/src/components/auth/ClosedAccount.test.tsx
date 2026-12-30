// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ProductEntryGate } from "./ProductEntryGate";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows the deletion receipt instead of the sign-in, and lets her sign out", async () => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = new URL(url, "https://example.org").pathname;
    calls.push(`${init.method ?? "GET"} ${path.replace(/^.*(?=\/(?:auth|me)\/)/, "")}`);
    if (path.endsWith("/auth/identity-mode")) {
      return Response.json({ method: "email_otp", email_otp_required: true });
    }
    if (path.endsWith("/auth/session")) {
      return Response.json({ detail: { code: "account_closed" } }, { status: 403 });
    }
    if (path.endsWith("/me/privacy")) {
      return Response.json({
        study_reminders: false, deletion_within_days: null, backups_kept_days: null,
        deletion_requested_at: "2026-12-24T15:00:00Z", deletion_completed_at: "2026-12-26T15:00:00Z",
      });
    }
    return new Response(null, { status: 503 });
  });
  render(<ProductEntryGate><p>inside</p></ProductEntryGate>);
  expect(await screen.findByText(/Your learner data was erased on/)).toBeTruthy();
  expect(screen.queryByText("inside")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(calls).toContain("POST /auth/sign-out"));
});
