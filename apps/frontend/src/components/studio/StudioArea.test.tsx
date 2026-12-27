// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { getMyProfile, listForges } from "@/lib/api-client";

import { StudioArea } from "./StudioArea";

const state = vi.hoisted(() => ({ pathname: "/", signedIn: true }));

vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/user-session", () => ({
  hasEmailIdentity: () => state.signedIn,
  loadEmailIdentitySession: async () => (state.signedIn ? "user-ana" : null),
  subscribeEmailIdentity: () => () => undefined,
  signOut: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  getMyProfile: vi.fn(async () => ({ email: "ana@example.com", display_name: "Ana Maria Ribeiro" })),
  updateMyLocale: vi.fn(),
  listForges: vi.fn(async () => ({
    items: [{ public_id: "f1", goal_id: "fine-tuning", title: "Roadmap", is_active: true }],
  })),
  listFundamentals: vi.fn(async () => ({
    goals: [{ goal_id: "rag-engineer" }, { goal_id: "fine-tuning" }],
  })),
}));

function visit(pathname: string, locale: "en" | "pt-BR" = "en") {
  state.pathname = pathname;
  return render(
    <NextIntlClientProvider locale={locale}>
      <StudioArea>page</StudioArea>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  state.signedIn = true;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  delete (globalThis as { __cfLocale?: string }).__cfLocale;
});

describe("studio area", () => {
  it("offers the same four destinations on wide and narrow screens", async () => {
    visit("/");
    await screen.findAllByRole("link", { name: "Fundamentals" });
    for (const name of ["studio-nav", "studio-nav-mobile"]) {
      const links = within(screen.getByTestId(name)).getAllByRole("link");
      expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
        ["Home", "/"],
        ["Roadmaps", "/forges"],
        ["Fundamentals", "/fundamentals/rag-engineer"],
        ["Report", "/report"],
      ]);
    }
  });

  it.each([
    ["/", "Home"],
    ["/forges", "Roadmaps"],
    ["/roadmap", "Roadmaps"],
    ["/study", "Roadmaps"],
    ["/validate", "Roadmaps"],
    ["/fundamentals/rag-engineer", "Fundamentals"],
    ["/report", "Report"],
  ])("marks where %s belongs", async (pathname, current) => {
    visit(pathname);
    const nav = await screen.findByTestId("studio-nav");
    await within(nav).findByRole("link", { name: "Fundamentals" });
    const marked = within(nav)
      .getAllByRole("link")
      .filter((link) => link.hasAttribute("aria-current"));
    expect(marked.map((link) => link.textContent)).toEqual([current]);
  });

  it.each(["/account", "/account/preferences", "/privacy", "/coding-agent", "/feedback", "/onboarding", "/forge"])(
    "marks no destination on %s",
    async (pathname) => {
      visit(pathname);
      const nav = await screen.findByTestId("studio-nav");
      expect(nav.querySelector("[aria-current]")).toBeNull();
    },
  );

  it("opens the guide of the Roadmap Goal from the map", async () => {
    visit("/roadmap");
    const nav = await screen.findByTestId("studio-nav");
    const guide = await within(nav).findByRole("link", { name: "Fundamentals" });
    expect(guide.getAttribute("href")).toBe("/fundamentals/fine-tuning");
  });

  it("opens the first guide when the Roadmap Goal has no edition", async () => {
    vi.mocked(listForges).mockResolvedValueOnce({
      items: [
        {
          public_id: "f2",
          goal_id: "llm-evals",
          title: "Roadmap",
          is_active: true,
          created_at: "2026-11-22T00:00:00Z",
          graph_run_id: "run",
          skills: 7, validated: 2, study_pct: 40, last_milestone: null,
        },
      ],
    });
    visit("/roadmap");
    const nav = await screen.findByTestId("studio-nav");
    const guide = await within(nav).findByRole("link", { name: "Fundamentals" });
    expect(guide.getAttribute("href")).toBe("/fundamentals/rag-engineer");
  });

  it("opens the account from her initials, and follows a new name", async () => {
    visit("/account/preferences");
    const link = await screen.findByRole("link", { name: "My account" });
    expect(link.getAttribute("href")).toBe("/account");
    expect(link.hasAttribute("aria-current")).toBe(true);
    await waitFor(() => expect(link.textContent).toBe("AR"));
    vi.mocked(getMyProfile).mockResolvedValueOnce({
      email: "ana@example.com", display_name: "Bia",
    } as Awaited<ReturnType<typeof getMyProfile>>);
    fireEvent(window, new Event("cf-profile-changed"));
    await waitFor(() => expect(link.textContent).toBe("B"));
  });

  it("speaks Portuguese", async () => {
    (globalThis as { __cfLocale?: string }).__cfLocale = "pt-BR";
    visit("/", "pt-BR");
    const nav = await screen.findByTestId("studio-nav");
    await within(nav).findByRole("link", { name: "Fundamentos" });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Início",
      "Trilhas",
      "Fundamentos",
      "Relatório",
    ]);
  });

  it("leaves Welcome outside the studio", () => {
    visit("/welcome");
    expect(document.querySelector("[data-area]")).toBeNull();
    expect(screen.queryByTestId("studio-topbar")).toBeNull();
  });

  it("shows a shared report without the learner's destinations", () => {
    state.signedIn = false;
    visit("/share/abc");
    expect(screen.getByTestId("studio-topbar")).toBeTruthy();
    expect(screen.queryByTestId("studio-nav")).toBeNull();
    expect(screen.queryByTestId("account-link")).toBeNull();
    expect(screen.getByRole("button", { name: "PT" })).toBeTruthy();
  });

  it("leaves the bar to the sign-in screen", () => {
    state.signedIn = false;
    visit("/roadmap");
    expect(document.querySelector('[data-area="studio"]')).toBeTruthy();
    expect(screen.queryByTestId("studio-topbar")).toBeNull();
  });
});
