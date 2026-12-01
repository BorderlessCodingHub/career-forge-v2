// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { CodingAgentPage } from "./CodingAgentPage";
import { ArtifactShell } from "@/components/layout/ArtifactShell";
import { SetupHeader } from "@/components/layout/SetupHeader";
import {
  createLearnerAgentCredential,
  listLearnerAgentCredentials,
  revokeLearnerAgentCredential,
} from "@/lib/api-client";

const session = vi.hoisted(() => ({
  signedIn: true,
}));

const navigation = vi.hoisted(() => ({
  pathname: "/onboarding",
}));

const store = vi.hoisted(() => ({
  rows: [] as { id: string; name: string; created_at: string }[],
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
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
  hasEmailIdentity: () => session.signedIn,
  signOut: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  getMyProfile: vi.fn(async () => ({ email: "ana@example.com" })),
  updateMyLocale: vi.fn(),
  listForges: vi.fn(async () => ({ items: [] })),
  listFundamentals: vi.fn(async () => ({ goals: [{ goal_id: "rag-engineer" }] })),
  listLearnerAgentCredentials: vi.fn(async () => store.rows.map((row) => ({ ...row }))),
  requestLearnerAgentCode: vi.fn(async () => undefined),
  createLearnerAgentCredential: vi.fn(async (input: { name: string }) => {
    const created = {
      id: `cred-${store.rows.length + 1}`,
      name: input.name,
      created_at: "2026-12-01T00:00:00Z",
      secret: `cfag_secret_${input.name}`,
    };
    store.rows = [...store.rows, { id: created.id, name: created.name, created_at: created.created_at }];
    return created;
  }),
  revokeLearnerAgentCredential: vi.fn(async (id: string) => {
    store.rows = store.rows.filter((row) => row.id !== id);
  }),
}));

function renderWithLocale(node: ReactNode, locale: "en" | "pt-BR" = "en") {
  if (locale === "pt-BR") {
    (globalThis as { __cfLocale?: string }).__cfLocale = "pt-BR";
  } else {
    delete (globalThis as { __cfLocale?: string }).__cfLocale;
  }
  return render(<NextIntlClientProvider locale={locale}>{node}</NextIntlClientProvider>);
}

afterEach(() => {
  cleanup();
  session.signedIn = true;
  navigation.pathname = "/onboarding";
  store.rows = [];
  delete (globalThis as { __cfLocale?: string }).__cfLocale;
  vi.clearAllMocks();
});

describe("coding agent top bar", () => {
  it("is available with email identity before the first forge", async () => {
    renderWithLocale(<SetupHeader />);
    const link = await screen.findByTestId("coding-agent-link");
    expect(link.textContent).toBe("Coding agent");
    expect(link.getAttribute("href")).toBe("/coding-agent");
    expect(screen.getByTestId("setup-topbar").contains(link)).toBe(true);
  });

  it("uses Agente de código in pt-BR and stays on the artifact bar", async () => {
    navigation.pathname = "/roadmap";
    renderWithLocale(<ArtifactShell>trail</ArtifactShell>, "pt-BR");
    const link = await screen.findByTestId("coding-agent-link");
    expect(link.textContent).toBe("Agente de código");
    expect(screen.getByTestId("artifact-topbar").contains(link)).toBe(true);
  });

  it("stays hidden without email identity", async () => {
    session.signedIn = false;
    navigation.pathname = "/welcome";
    renderWithLocale(<SetupHeader />);
    expect(screen.queryByTestId("coding-agent-link")).toBeNull();
    expect(screen.queryByTestId("setup-topbar")).toBeNull();
  });
});

describe("coding agent page", () => {
  it("asks for a fresh proof, shows the secret once, and lists names", async () => {
    renderWithLocale(<CodingAgentPage />);
    expect(await screen.findByTestId("coding-agent-empty")).toBeTruthy();

    fireEvent.change(screen.getByTestId("coding-agent-name"), {
      target: { value: "Cursor" },
    });
    fireEvent.click(screen.getByTestId("coding-agent-create"));
    expect(await screen.findByTestId("coding-agent-error")).toHaveProperty(
      "textContent",
      "Enter your Career Forge password or an email code.",
    );
    expect(createLearnerAgentCredential).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId("coding-agent-password"), {
      target: { value: "correct-horse" },
    });
    fireEvent.click(screen.getByTestId("coding-agent-create"));

    expect(await screen.findByTestId("coding-agent-secret")).toHaveProperty(
      "textContent",
      "cfag_secret_Cursor",
    );
    expect(screen.getByTestId("coding-agent-secret-once").textContent).toContain(
      "will not show it again",
    );
    await waitFor(() => {
      expect(createLearnerAgentCredential).toHaveBeenCalledWith({
        name: "Cursor",
        password: "correct-horse",
      });
    });
    const listed = screen.getByTestId("coding-agent-list");
    expect(listed.textContent).toContain("Cursor");
    expect(listed.textContent).not.toContain("cfag_secret_Cursor");
    expect(listLearnerAgentCredentials).toHaveBeenCalled();
  });

  it("revokes one credential and leaves the other", async () => {
    store.rows = [
      { id: "laptop", name: "Laptop", created_at: "2026-12-01T00:00:00Z" },
      { id: "desktop", name: "Desktop", created_at: "2026-12-01T00:00:01Z" },
    ];
    renderWithLocale(<CodingAgentPage />);
    expect(await screen.findByTestId("coding-agent-list")).toHaveProperty(
      "textContent",
      expect.stringContaining("Laptop"),
    );
    expect(screen.getByTestId("coding-agent-list").textContent).toContain("Desktop");

    fireEvent.click(screen.getByTestId("coding-agent-revoke-laptop"));
    await waitFor(() => {
      expect(revokeLearnerAgentCredential).toHaveBeenCalledWith("laptop");
    });
    expect(screen.getByTestId("coding-agent-list").textContent).not.toContain("Laptop");
    expect(screen.getByTestId("coding-agent-list").textContent).toContain("Desktop");
  });

  it("tells a signed-out learner to sign in", async () => {
    session.signedIn = false;
    renderWithLocale(<CodingAgentPage />);
    expect(await screen.findByTestId("coding-agent-blocked")).toHaveProperty(
      "textContent",
      "Sign in to create a Learner agent credential.",
    );
    expect(screen.queryByTestId("coding-agent-create")).toBeNull();
  });
});
