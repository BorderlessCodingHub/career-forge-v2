// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { CodingAgentConnectPage } from "./CodingAgentConnectPage";
import {
  allowCodingAgentConnect,
  getCodingAgentConnect,
  leaveCodingAgentConnect,
  refuseCodingAgentConnect,
} from "@/lib/api-client";

const session = vi.hoisted(() => ({
  signedIn: true,
  email: "ana@example.com",
}));

vi.mock("@/lib/user-session", () => ({
  hasEmailIdentity: () => session.signedIn,
}));

vi.mock("@/lib/api-client", () => ({
  getCodingAgentConnect: vi.fn(async () => ({
    id: "visit-1",
    name: "Cursor",
    email: session.email,
    adding_another: false,
  })),
  allowCodingAgentConnect: vi.fn(async () => ({
    name: "Cursor",
    email: session.email,
    secret: "cfag_should_not_appear",
  })),
  refuseCodingAgentConnect: vi.fn(async () => ({
    name: "Cursor",
    email: session.email,
    secret: "cfag_should_not_appear",
  })),
  leaveCodingAgentConnect: vi.fn(async () => ({
    name: "Cursor",
    email: session.email,
    secret: "cfag_should_not_appear",
  })),
}));

function renderWithLocale(node: ReactNode) {
  return render(<NextIntlClientProvider locale="en">{node}</NextIntlClientProvider>);
}

afterEach(() => {
  cleanup();
  session.signedIn = true;
  session.email = "ana@example.com";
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

  it("shows Allow for the email on the screen after she signs in on the same visit", async () => {
    session.signedIn = false;
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);

    expect(await screen.findByTestId("coding-agent-connect-signed-out")).toBeTruthy();
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(screen.queryByText("This visit could not be read.")).toBeNull();
    expect(getCodingAgentConnect).not.toHaveBeenCalled();

    session.signedIn = true;
    session.email = "ana-now@example.com";
    window.dispatchEvent(new Event("focus"));

    expect(await screen.findByTestId("coding-agent-connect-email")).toHaveProperty(
      "textContent",
      "ana-now@example.com",
    );
    expect(screen.getByTestId("coding-agent-connect-allow")).toBeTruthy();
    expect(getCodingAgentConnect).toHaveBeenCalledWith("visit-1");
    expect(document.body.textContent).not.toContain("cfag_");
  });

  it("stays open when Sign out revokes the browser session, then Allow names the email she signs in with", async () => {
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);
    expect(await screen.findByTestId("coding-agent-connect-email")).toHaveProperty(
      "textContent",
      "ana@example.com",
    );

    vi.mocked(getCodingAgentConnect).mockRejectedValueOnce(
      Object.assign(new Error("session ended"), { status: 401 }),
    );
    window.dispatchEvent(new Event("focus"));

    expect(await screen.findByTestId("coding-agent-connect-signed-out")).toBeTruthy();
    expect(screen.queryByText("This visit could not be read.")).toBeNull();
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();

    session.email = "bia@example.com";
    window.dispatchEvent(new Event("focus"));

    expect(await screen.findByTestId("coding-agent-connect-email")).toHaveProperty(
      "textContent",
      "bia@example.com",
    );
    fireEvent.click(screen.getByTestId("coding-agent-connect-allow"));

    const confirmation = await screen.findByTestId("coding-agent-connect-confirmation");
    expect(confirmation.textContent).toContain("Cursor");
    expect(confirmation.textContent).toContain("bia@example.com");
    expect(confirmation.textContent).toContain("You allowed");
    expect(document.body.textContent).not.toContain("cfag_should_not_appear");
    expect(allowCodingAgentConnect).toHaveBeenCalledWith("visit-1");
  });

  it("says she is adding another when the claimed name is already granted", async () => {
    vi.mocked(getCodingAgentConnect).mockResolvedValueOnce({
      id: "visit-2",
      name: "Cursor",
      email: "ana@example.com",
      adding_another: true,
    });
    renderWithLocale(<CodingAgentConnectPage visitId="visit-2" />);

    expect(await screen.findByTestId("coding-agent-connect-adding-another")).toHaveProperty(
      "textContent",
      "You are adding another Cursor.",
    );
    expect(screen.getByTestId("coding-agent-connect-allow")).toBeTruthy();
    expect(document.body.textContent).not.toContain("cfag_");
  });

  it("refusing the visit grants nothing and the Coding agent has to start again", async () => {
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);
    fireEvent.click(await screen.findByTestId("coding-agent-connect-refuse"));

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(document.body.textContent).not.toContain("cfag_should_not_appear");
    expect(refuseCodingAgentConnect).toHaveBeenCalledWith("visit-1");
  });

  it("leaving the visit grants nothing and the Coding agent has to start again", async () => {
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);
    fireEvent.click(await screen.findByTestId("coding-agent-connect-leave"));

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(document.body.textContent).not.toContain("cfag_should_not_appear");
    expect(leaveCodingAgentConnect).toHaveBeenCalledWith("visit-1");
    expect(allowCodingAgentConnect).not.toHaveBeenCalled();
  });

  it("shows the ended visit when Allow is no longer possible", async () => {
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);
    const allow = await screen.findByTestId("coding-agent-connect-allow");
    vi.mocked(allowCodingAgentConnect).mockRejectedValueOnce(
      Object.assign(new Error("This Coding agent was not allowed. Try again."), { status: 410 }),
    );
    fireEvent.click(allow);

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByText("This Coding agent was not allowed. Try again.")).toBeNull();
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
  });

  it("keeps Allow when the failure is not a gone visit", async () => {
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);
    const allow = await screen.findByTestId("coding-agent-connect-allow");
    vi.mocked(allowCodingAgentConnect).mockRejectedValueOnce(
      Object.assign(new Error("Start the Coding agent connect again."), { status: 400 }),
    );
    fireEvent.click(allow);

    expect(await screen.findByText("This Coding agent was not allowed. Try again.")).toBeTruthy();
    expect(screen.queryByTestId("coding-agent-connect-ended")).toBeNull();
    expect(screen.getByTestId("coding-agent-connect-allow")).toBeTruthy();
  });

  it("shows nothing granted when the link was opened on another device", async () => {
    vi.mocked(getCodingAgentConnect).mockRejectedValueOnce(
      Object.assign(new Error("cfag_should_not_appear"), { status: 410 }),
    );
    renderWithLocale(<CodingAgentConnectPage visitId="visit-1" />);

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(document.body.textContent).not.toContain("cfag_should_not_appear");
  });
});
