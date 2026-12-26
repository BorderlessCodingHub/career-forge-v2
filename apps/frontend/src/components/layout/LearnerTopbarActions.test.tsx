// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { IdentityGateShell } from "@/components/auth/IdentityGateShell";
import { ArtifactShell } from "@/components/layout/ArtifactShell";
import { LearnerTopbarActions } from "@/components/layout/LearnerTopbarActions";
import { updateMyLocale } from "@/lib/api-client";

vi.mock("next/navigation", () => ({
  usePathname: () => "/coding-agent",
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
  hasEmailIdentity: () => true,
  loadEmailIdentitySession: async () => "user-ana",
  subscribeEmailIdentity: () => () => undefined,
  signOut: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  getMyProfile: vi.fn(async () => ({ email: "ana@example.com" })),
  updateMyLocale: vi.fn(),
  listFundamentals: vi.fn(async () => ({
    goals: [{ goal_id: "rag-engineer" }],
  })),
  listForges: vi.fn(async () => ({ items: [] })),
}));

function renderActions(locale: "en" | "pt-BR" = "en") {
  return render(
    <NextIntlClientProvider locale={locale}>
      <LearnerTopbarActions fundamentals codingAgent feedback signOut />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  delete (globalThis as { __cfLocale?: string }).__cfLocale;
});

describe("learner top bar", () => {
  it("opens the account menu with the actions this page already has", async () => {
    renderActions();

    expect(screen.queryByTestId("learner-topbar-menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));

    const menu = await screen.findByTestId("learner-topbar-menu");
    expect(await within(menu).findByRole("link", { name: "Fundamentals" })).toBeTruthy();
    expect(within(menu).getByRole("link", { name: "Coding agent" })).toBeTruthy();
    expect(await within(menu).findByRole("link", { name: "Feedback" })).toBeTruthy();
    expect(within(menu).getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
    expect(within(menu).getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(within(menu).queryByRole("link", { name: "Mentor report" })).toBeNull();
  });

  it("closes the account menu on a link, Escape, or a click outside", async () => {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = await screen.findByTestId("learner-topbar-menu");
    fireEvent.click(await within(menu).findByRole("link", { name: "Coding agent" }));
    expect(screen.queryByTestId("learner-topbar-menu")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(await screen.findByTestId("learner-topbar-menu")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("learner-topbar-menu")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(await screen.findByTestId("learner-topbar-menu")).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId("learner-topbar-menu")).toBeNull();
  });

  it("keeps the wide row and hides the menu button from that row", () => {
    renderActions();
    expect(screen.getByTestId("learner-topbar-row").className).toContain("lg:flex");
    expect(screen.getByRole("button", { name: "Account menu" }).parentElement?.className).toContain(
      "lg:hidden",
    );
  });

  it("collapses earlier when the bar also carries the mentor report", () => {
    render(<LearnerTopbarActions mentorReport signOut />);
    expect(screen.getByTestId("learner-topbar-row").className).toContain("xl:flex");
  });

  it("switches language inside the open menu", async () => {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = await screen.findByTestId("learner-topbar-menu");
    fireEvent.click(within(menu).getByRole("button", { name: "PT" }));
    await waitFor(() => {
      expect(updateMyLocale).toHaveBeenCalledWith("pt-BR");
    });
    expect(screen.getByTestId("learner-topbar-menu")).toBeTruthy();
  });

  it("names the menu in Portuguese", () => {
    (globalThis as { __cfLocale?: string }).__cfLocale = "pt-BR";
    render(
      <NextIntlClientProvider locale="pt-BR">
        <LearnerTopbarActions signOut />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("button", { name: "Menu da conta" })).toBeTruthy();
  });

  it("keeps the trail title in the row and puts Mentor report in the menu", async () => {
    render(
      <NextIntlClientProvider locale="en">
        <ArtifactShell trackName="RAG engineer">trail</ArtifactShell>
      </NextIntlClientProvider>,
    );
    expect(screen.getByText("Your trail")).toBeTruthy();
    expect(screen.getByText("RAG engineer")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = await screen.findByTestId("learner-topbar-menu");
    const report = await within(menu).findByRole("link", { name: "Mentor report" });
    expect(report.className).toContain("bg-accent");
    expect(screen.getByText("RAG engineer")).toBeTruthy();
  });

  it("puts the sign-in bar above the card so the menu receives the press", async () => {
    render(
      <NextIntlClientProvider locale="en">
        <IdentityGateShell>card</IdentityGateShell>
      </NextIntlClientProvider>,
    );
    const header = screen.getByTestId("identity-gate-topbar");
    const card = header.nextElementSibling as HTMLElement;
    expect(header.className).toContain("z-30");
    expect(card.className).toContain("z-10");

    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = await screen.findByTestId("learner-topbar-menu");
    fireEvent.click(within(menu).getByRole("link", { name: "Back to Welcome" }));
    expect(screen.queryByTestId("learner-topbar-menu")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const reopened = await screen.findByTestId("learner-topbar-menu");
    fireEvent.click(within(reopened).getByRole("button", { name: "PT" }));
    await waitFor(() => {
      expect(updateMyLocale).toHaveBeenCalledWith("pt-BR");
    });
    expect(screen.getByTestId("learner-topbar-menu")).toBeTruthy();
  });
});
