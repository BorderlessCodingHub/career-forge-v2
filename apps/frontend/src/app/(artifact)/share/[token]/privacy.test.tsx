// @vitest-environment jsdom

import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

import ShareForgePage from "./page";

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "synthetic" }) }));
vi.mock("@/components/studio", () => ({
  SplitPage: ({ children }: { children: ReactNode }) => children,
}));
const read = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ fetchSharedForge: read }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  read.mockReset();
});

const copy = {
  track: { title: "Demo" },
  nodes: [{ node_id: "test", title: "WITHDRAWN" }],
  evidence: [],
};

const refusal = Object.assign(new Error("gone"), { status: 404 });

it("removes the visible copy when its next check fails", async () => {
  vi.useFakeTimers();
  read.mockResolvedValueOnce(copy).mockRejectedValueOnce(refusal);
  await act(async () => { render(<ShareForgePage />); });
  expect(screen.getByText("WITHDRAWN")).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
  expect(screen.queryByText("WITHDRAWN")).toBeNull();
  expect(screen.getByTestId("share-error")).toBeTruthy();
});

it("discards a stale response after the page has been hidden", async () => {
  let finish!: (value: typeof copy) => void;
  read.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  render(<ShareForgePage />);
  act(() => { window.dispatchEvent(new Event("pagehide")); });
  await act(async () => { finish(copy); });
  expect(screen.queryByText("WITHDRAWN")).toBeNull();
  read.mockRejectedValueOnce(refusal);
  await act(async () => { window.dispatchEvent(new Event("pageshow")); });
  expect(screen.getByTestId("share-error")).toBeTruthy();
});

it("says it is trying again when only the connection failed, and brings the copy back", async () => {
  vi.useFakeTimers();
  read.mockResolvedValueOnce(copy).mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(copy);
  await act(async () => { render(<ShareForgePage />); });
  await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
  expect(screen.queryByText("WITHDRAWN")).toBeNull();
  expect(screen.queryByTestId("share-error")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("trying again");
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(screen.getByText("WITHDRAWN")).toBeTruthy();
});

it("explains an empty page while the reader is offline", async () => {
  read.mockResolvedValueOnce(copy);
  await act(async () => { render(<ShareForgePage />); });
  act(() => { window.dispatchEvent(new Event("offline")); });
  expect(screen.queryByText("WITHDRAWN")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("trying again");
});
