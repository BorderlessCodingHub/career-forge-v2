// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

import ForgesListPage from "./page";

const api = vi.hoisted(() => ({
  listForges: vi.fn().mockResolvedValue({
    items: [
      {
        public_id: "example",
        title: "Example roadmap",
        goal_id: null,
        created_at: "2026-12-01T00:00:00Z",
        is_active: false,
      },
    ],
  }),
  getMyProfile: vi.fn().mockResolvedValue(null),
  mintShareLink: vi.fn(),
}));

vi.mock("@/lib/api-client", () => api);
vi.mock("@/lib/use-email-identity", () => ({ useEmailIdentity: () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/auth", () => ({
  ProductEntryGate: ({ children }: { children: ReactNode }) => children,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ["en", /anyone with the link/i, /approved skills/i, "Cancel", "Create and copy public link"],
  ["pt-BR", /qualquer pessoa com o link/i, /habilidades aprovadas/i, "Cancelar", "Criar e copiar link público"],
] as const)("reviews public fields and defaults to seven days before sharing (%s)", async (
  locale, audience, approved, cancel, confirm,
) => {
  vi.stubGlobal("__cfLocale", locale);
  render(<ForgesListPage />);

  const trigger = await screen.findByTestId("forge-overflow-example");
  fireEvent.click(trigger);
  fireEvent.click(screen.getByTestId("forge-share-example"));
  expect(api.mintShareLink).not.toHaveBeenCalled();
  const review = within(screen.getByRole("group"));
  expect(review.getByText(audience)).toBeTruthy();
  expect(review.getByText(approved)).toBeTruthy();
  expect(review.getByRole("button", { name: confirm })).toBeTruthy();
  const expiry = review.getByRole<HTMLSelectElement>("combobox");
  expect(Array.from(expiry.options, (option) => option.value)).toEqual(["1", "7", "30"]);
  expect(expiry.value).toBe("7");
  fireEvent.change(expiry, { target: { value: "1" } });
  fireEvent.click(review.getByRole("button", { name: cancel }));
  expect(screen.queryByRole("group")).toBeNull();
  expect(document.activeElement).toBe(trigger);

  fireEvent.click(trigger);
  fireEvent.click(screen.getByTestId("forge-share-example"));
  const reopened = screen.getByRole<HTMLSelectElement>("combobox");
  expect(reopened.value).toBe("7");
  fireEvent.keyDown(reopened, { key: "Escape" });
  expect(screen.queryByRole("group")).toBeNull();
  expect(api.mintShareLink).not.toHaveBeenCalled();
});
