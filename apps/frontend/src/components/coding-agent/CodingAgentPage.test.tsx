// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { CodingAgentPage } from "./CodingAgentPage";
import { ArtifactShell } from "@/components/layout/ArtifactShell";
import { SetupHeader } from "@/components/layout/SetupHeader";
import { listLearnerAgentCredentials, revokeLearnerAgentCredential } from "@/lib/api-client";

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
  it("lists the credential by name and the time she allowed it, and does not ask for a password, an email code, or a name", async () => {
    store.rows = [
      { id: "cursor", name: "Cursor", created_at: "2026-12-04T15:30:00Z" },
    ];
    renderWithLocale(<CodingAgentPage />);

    const listed = await screen.findByTestId("coding-agent-list");
    expect(listed.textContent).toContain("Cursor");
    expect(listed.textContent).toContain("2026-12-04 15:30:00 UTC");
    expect(screen.queryByTestId("coding-agent-name")).toBeNull();
    expect(screen.queryByTestId("coding-agent-password")).toBeNull();
    expect(screen.queryByTestId("coding-agent-code")).toBeNull();
    expect(screen.queryByTestId("coding-agent-request-code")).toBeNull();
    expect(screen.queryByTestId("coding-agent-create")).toBeNull();
    expect(screen.queryByTestId("coding-agent-secret")).toBeNull();
    expect(listed.textContent).not.toContain("cfag_");
    expect(listLearnerAgentCredentials).toHaveBeenCalled();
  });

  it("distinguishes two credentials allowed in the same minute by the second", async () => {
    store.rows = [
      { id: "cursor-early", name: "Cursor", created_at: "2026-12-04T15:30:01Z" },
      { id: "cursor-later", name: "Cursor", created_at: "2026-12-04T15:30:59Z" },
    ];
    renderWithLocale(<CodingAgentPage />);

    const rows = await screen.findAllByTestId("coding-agent-credential");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("2026-12-04 15:30:01 UTC");
    expect(rows[0].textContent).not.toContain("15:30:59");
    expect(rows[1].textContent).toContain("2026-12-04 15:30:59 UTC");
    expect(rows[1].textContent).not.toContain("15:30:01");
    expect(screen.getByTestId("coding-agent-list").textContent).not.toContain("cfag_");
  });

  it("distinguishes two credentials with the same name by the time she allowed each", async () => {
    store.rows = [
      { id: "cursor-early", name: "Cursor", created_at: "2026-12-04T15:30:00Z" },
      { id: "cursor-later", name: "Cursor", created_at: "2026-12-04T16:45:00Z" },
    ];
    renderWithLocale(<CodingAgentPage />);

    const rows = await screen.findAllByTestId("coding-agent-credential");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Cursor");
    expect(rows[0].textContent).toContain("2026-12-04 15:30:00 UTC");
    expect(rows[0].textContent).not.toContain("16:45");
    expect(rows[1].textContent).toContain("Cursor");
    expect(rows[1].textContent).toContain("2026-12-04 16:45:00 UTC");
    expect(rows[1].textContent).not.toContain("15:30");
    expect(screen.getByTestId("coding-agent-list").textContent).not.toContain("cfag_");
  });

  it("revokes one credential and leaves the other", async () => {
    store.rows = [
      { id: "laptop", name: "Laptop", created_at: "2026-12-04T15:30:00Z" },
      { id: "desktop", name: "Desktop", created_at: "2026-12-04T16:45:00Z" },
    ];
    renderWithLocale(<CodingAgentPage />);
    const listed = await screen.findByTestId("coding-agent-list");
    expect(listed.textContent).toContain("Laptop");
    expect(listed.textContent).toContain("2026-12-04 15:30:00 UTC");
    expect(listed.textContent).toContain("Desktop");
    expect(listed.textContent).toContain("2026-12-04 16:45:00 UTC");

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
      "Sign in to see the Coding agents you have allowed.",
    );
    expect(screen.getByTestId("coding-agent-manual")).toBeTruthy();
    expect(screen.queryByTestId("coding-agent-create")).toBeNull();
  });

  it("shows four user-level commands for this site, and never a secret", async () => {
    const previousBackend = process.env.NEXT_PUBLIC_BACKEND_URL;
    const previousApi = process.env.NEXT_PUBLIC_API_URL;
    delete process.env.NEXT_PUBLIC_BACKEND_URL;
    delete process.env.NEXT_PUBLIC_API_URL;
    renderWithLocale(<CodingAgentPage />);
    const manual = screen.getByTestId("coding-agent-manual");
    expect(manual.textContent).toContain("Connect your agent");
    expect(manual.textContent).toContain("click Allow");
    expect(manual.textContent).toContain("Signing out does not revoke it");
    expect(manual.textContent).toContain("Do not replace the file");
    const url = `${window.location.origin}/career-forge/mcp`;
    await waitFor(() => {
      expect(screen.getByTestId("coding-agent-command-cursor").textContent).toContain(
        `"url": "${url}"`,
      );
    });
    const commands = screen.getByTestId("coding-agent-commands").textContent ?? "";
    expect(commands).toContain("mcpServers");
    expect(commands).toContain("Leave every other server as it is.");
    expect(commands).toContain("claude mcp add --transport http --scope user");
    expect(commands).toContain("codex mcp login career-forge");
    expect(commands).toContain("opencode mcp add career-forge --global");
    expect(commands).not.toContain("/agent/connect");
    expect(commands).not.toContain("cfag_");
    expect(commands).not.toContain("http://localhost:8000");
    if (previousBackend === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
    else process.env.NEXT_PUBLIC_BACKEND_URL = previousBackend;
    if (previousApi === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = previousApi;
    expect(screen.queryByTestId("coding-agent-name")).toBeNull();
    expect(screen.queryByTestId("coding-agent-password")).toBeNull();
    expect(screen.queryByTestId("coding-agent-secret")).toBeNull();
  });

  it("uses this site even when a separate API URL is configured", async () => {
    const previousBackend = process.env.NEXT_PUBLIC_BACKEND_URL;
    const previousApi = process.env.NEXT_PUBLIC_API_URL;
    process.env.NEXT_PUBLIC_BACKEND_URL = "http://localhost:8000";
    delete process.env.NEXT_PUBLIC_API_URL;
    renderWithLocale(<CodingAgentPage />);
    const url = `${window.location.origin}/career-forge/mcp`;
    await waitFor(() => {
      expect(screen.getByTestId("coding-agent-command-claude").textContent).toContain(url);
    });
    const commands = screen.getByTestId("coding-agent-commands").textContent ?? "";
    expect(commands).not.toContain("http://localhost:8000");
    if (previousBackend === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
    else process.env.NEXT_PUBLIC_BACKEND_URL = previousBackend;
    if (previousApi === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = previousApi;
  });

  it("copies one command and leaves the others", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderWithLocale(<CodingAgentPage />);
    const command = screen.getByTestId("coding-agent-command-cursor");
    await waitFor(() => {
      expect(command.textContent).toContain(`${window.location.origin}/career-forge/mcp`);
    });
    fireEvent.click(screen.getByTestId("coding-agent-command-copy-cursor"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(command.textContent);
    });
    expect(screen.getByTestId("coding-agent-command-copy-cursor").textContent).toBe("Copied");
    expect(screen.getByTestId("coding-agent-command-copy-claude").textContent).toBe("Copy");
  });

  it("uses the Portuguese manual and the same commands", () => {
    renderWithLocale(<CodingAgentPage />, "pt-BR");
    const manual = screen.getByTestId("coding-agent-manual");
    expect(manual.textContent).toContain("Conectar seu agente");
    expect(manual.textContent).toContain("Permitir");
    expect(manual.textContent).toContain("Não substitua o arquivo");
    const commands = screen.getByTestId("coding-agent-commands").textContent ?? "";
    expect(commands).toContain("claude mcp add --transport http --scope user");
    expect(commands).not.toContain("/agent/connect");
    expect(screen.getByTestId("coding-agent-command-copy-cursor").textContent).toBe("Copiar");
  });
});
