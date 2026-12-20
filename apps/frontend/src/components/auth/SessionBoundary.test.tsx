// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { adoptSession } from "@/lib/user-session";
import { SessionBoundary } from "./SessionBoundary";
import { SignOutButton } from "./SignOutButton";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps a retry action after the signed-in interface disappears", async () => {
  adoptSession("learner");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 503 }));
  render(
    <SessionBoundary>
      <SignOutButton />
    </SessionBoundary>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
  expect((await screen.findByRole("alert")).textContent).toContain("session");
  expect(screen.queryByTestId("sign-out-button")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try signing out again" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
});
