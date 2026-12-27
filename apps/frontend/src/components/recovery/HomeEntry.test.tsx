// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { checkAuthSession, getIdentityMode } from "@/lib/api-client";

import { HomeEntry } from "./HomeEntry";

const state = vi.hoisted(() => ({ push: vi.fn(), search: "", user: null as string | null }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: state.push, replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(state.search),
}));
vi.mock("@/lib/user-session", () => ({
  hasEmailIdentity: () => Boolean(state.user),
  hasClosedAccount: () => false,
  loadEmailIdentitySession: async () => state.user,
  subscribeEmailIdentity: () => () => undefined,
}));
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  getIdentityMode: vi.fn(),
  checkAuthSession: vi.fn(),
}));
vi.mock("./LandingRecoveryGate", () => ({ LandingRecoveryGate: () => <p>learner home</p> }));

beforeEach(() => {
  state.search = "";
  state.user = null;
  vi.mocked(getIdentityMode).mockResolvedValue({
    method: "borderless_password",
    email_otp_required: false,
  } as Awaited<ReturnType<typeof getIdentityMode>>);
  vi.mocked(checkAuthSession).mockResolvedValue(true);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("opens the bench to a visitor and asks for the account only when she goes on", async () => {
  render(<HomeEntry />);
  expect(await screen.findByTestId("bench")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/?signin=1");
  expect(screen.queryByTestId("studio-nav")).toBeNull();
  expect(screen.queryByTestId("identity-gate")).toBeNull();
  fireEvent.click(screen.getByTestId("goal-llm-evals"));
  fireEvent.click(screen.getByTestId("bench-create"));
  expect(state.push).toHaveBeenCalledWith("/?new=start&goal=llm-evals");
});

it.each([
  ["new=start&goal=llm-evals", "Create your roadmap"],
  ["signin=1", "Enter the Studio"],
  ["oauth=failed", "Enter the Studio"],
  ["account=forgot", "Enter the Studio"],
])("asks for the account on ?%s", async (search, title) => {
  state.search = search;
  render(<HomeEntry />);
  expect(await screen.findByRole("heading", { level: 1, name: title })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Bench" }).getAttribute("href")).toBe("/");
  expect(screen.queryByText("learner home")).toBeNull();
});

it("opens Início to a learner", async () => {
  state.user = "user-ana";
  render(<HomeEntry />);
  expect(await screen.findByText("learner home")).toBeTruthy();
  expect(screen.queryByTestId("bench")).toBeNull();
});
