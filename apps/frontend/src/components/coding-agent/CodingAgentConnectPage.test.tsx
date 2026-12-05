// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { CodingAgentConnectPage } from "./CodingAgentConnectPage";
import { allowCodingAgentConnect, getCodingAgentConnect } from "@/lib/api-client";

vi.mock("@/lib/user-session", () => ({
  hasEmailIdentity: () => true,
}));

vi.mock("@/lib/api-client", () => ({
  getCodingAgentConnect: vi.fn(async () => ({
    id: "visit-1",
    name: "Cursor",
    email: "ana@example.com",
  })),
  allowCodingAgentConnect: vi.fn(async () => ({
    name: "Cursor",
    email: "ana@example.com",
    secret: "cfag_should_not_appear",
  })),
}));

function renderWithLocale(node: ReactNode) {
  return render(<NextIntlClientProvider locale="en">{node}</NextIntlClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("coding agent connect visit", () => {
  it("shows her email and the three acts", async () => {
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);

    expect(await screen.findByTestId("coding-agent-connect-email")).toHaveProperty(
      "textContent",
      "ana@example.com",
    );
    const acts = screen.getByTestId("coding-agent-connect-acts");
    expect(acts.textContent).toContain("List your saved Roadmaps.");
    expect(acts.textContent).toContain("Read the active Roadmap.");
    expect(acts.textContent).toContain(
      "Mark or unmark one Task or one Reference on a Node that is not locked.",
    );
    expect(getCodingAgentConnect).toHaveBeenCalledWith("visit-1");
    expect(document.body.textContent).not.toContain("cfag_");
  });

  it("confirms the agent and the email after Allow, and never shows the secret", async () => {
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);
    fireEvent.click(await screen.findByTestId("coding-agent-connect-allow"));

    const confirmation = await screen.findByTestId("coding-agent-connect-confirmation");
    expect(confirmation.textContent).toContain("Cursor");
    expect(confirmation.textContent).toContain("ana@example.com");
    expect(confirmation.textContent).toContain("You allowed");
    expect(document.body.textContent).not.toContain("cfag_should_not_appear");
    expect(allowCodingAgentConnect).toHaveBeenCalledWith("visit-1");
  });
});
