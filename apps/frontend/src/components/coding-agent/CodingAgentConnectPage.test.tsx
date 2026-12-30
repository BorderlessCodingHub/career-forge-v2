// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { CodingAgentConnectPage } from "./CodingAgentConnectPage";
import {
  allowCodingAgentAuthorization,
  leaveCodingAgentAuthorization,
  loadCodingAgentAuthorization,
  refuseCodingAgentAuthorization,
} from "@/lib/api-client";

const CONNECT_SEARCH =
  "?client_id=client-1&response_type=code&redirect_uri=http%3A%2F%2F127.0.0.1%3A33418%2Fcallback&code_challenge=abc&code_challenge_method=S256&state=xyz";
const REDIRECT_TO = "http://127.0.0.1:33418/callback?code=one&state=xyz";

const session = vi.hoisted(() => ({
  signedIn: true,
  email: "ana@example.com",
}));

const navigation = vi.hoisted(() => ({
  assign: vi.fn(),
  search: "",
  href: "http://localhost/career-forge/coding-agent/connect",
}));

Object.defineProperty(window, "location", {
  configurable: true,
  value: navigation,
});

vi.mock("@/lib/user-session", () => ({
  hasEmailIdentity: () => session.signedIn,
  loadEmailIdentitySession: async () => (session.signedIn ? "user-ana" : null),
}));

vi.mock("@/lib/api-client", () => ({
  loadCodingAgentAuthorization: vi.fn(async () => ({
    id: "visit-1",
    name: "Cursor",
    email: session.email,
    adding_another: false,
  })),
  allowCodingAgentAuthorization: vi.fn(async () => ({
    redirect_to: REDIRECT_TO,
  })),
  refuseCodingAgentAuthorization: vi.fn(async () => undefined),
  leaveCodingAgentAuthorization: vi.fn(async () => undefined),
}));

function renderWithLocale(node: ReactNode) {
  return render(<NextIntlClientProvider locale="en">{node}</NextIntlClientProvider>);
}

function openVisit() {
  navigation.search = CONNECT_SEARCH;
}

afterEach(() => {
  cleanup();
  session.signedIn = true;
  session.email = "ana@example.com";
  navigation.search = "";
  navigation.assign.mockReset();
  vi.clearAllMocks();
});

describe("coding agent connect visit", () => {
  it("shows her email and the four acts", async () => {
    openVisit();
    renderWithLocale(<CodingAgentConnectPage />);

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
    expect(acts.textContent).toContain("Teach the Next Node, or another open Node you choose.");
    expect(loadCodingAgentAuthorization).toHaveBeenCalledWith(CONNECT_SEARCH);
    expect(document.body.textContent).not.toContain("cfag_");
    expect(screen.queryByTestId("coding-agent-connect-confirmation")).toBeNull();
  });

  it("returns the browser to the client after Allow, and never shows a secret", async () => {
    openVisit();
    renderWithLocale(<CodingAgentConnectPage />);
    fireEvent.click(await screen.findByTestId("coding-agent-connect-allow"));

    await vi.waitFor(() => {
      expect(navigation.assign).toHaveBeenCalledWith(REDIRECT_TO);
    });
    expect(document.body.textContent).not.toContain("cfag_");
    expect(document.body.textContent).not.toContain(REDIRECT_TO);
    expect(screen.queryByTestId("coding-agent-connect-confirmation")).toBeNull();
    expect(allowCodingAgentAuthorization).toHaveBeenCalledWith("visit-1");
  });

  it("shows Allow for the email on the screen after she signs in on the same visit", async () => {
    openVisit();
    session.signedIn = false;
    renderWithLocale(<CodingAgentConnectPage />);

    expect(await screen.findByTestId("coding-agent-connect-signed-out")).toBeTruthy();
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(screen.queryByText("This visit could not be read.")).toBeNull();
    expect(loadCodingAgentAuthorization).not.toHaveBeenCalled();

    session.signedIn = true;
    session.email = "ana-now@example.com";
    window.dispatchEvent(new Event("focus"));

    expect(await screen.findByTestId("coding-agent-connect-email")).toHaveProperty(
      "textContent",
      "ana-now@example.com",
    );
    expect(screen.getByTestId("coding-agent-connect-allow")).toBeTruthy();
    expect(loadCodingAgentAuthorization).toHaveBeenCalledWith(CONNECT_SEARCH);
    expect(document.body.textContent).not.toContain("cfag_");
  });

  it("stays open when Sign out revokes the browser session, then Allow returns to the client", async () => {
    openVisit();
    renderWithLocale(<CodingAgentConnectPage />);
    expect(await screen.findByTestId("coding-agent-connect-email")).toHaveProperty(
      "textContent",
      "ana@example.com",
    );

    vi.mocked(loadCodingAgentAuthorization).mockRejectedValueOnce(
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

    await vi.waitFor(() => {
      expect(navigation.assign).toHaveBeenCalledWith(REDIRECT_TO);
    });
    expect(document.body.textContent).not.toContain("cfag_");
    expect(allowCodingAgentAuthorization).toHaveBeenCalledWith("visit-1");
  });

  it("says she is adding another when that name is already granted", async () => {
    openVisit();
    vi.mocked(loadCodingAgentAuthorization).mockResolvedValueOnce({
      id: "visit-2",
      name: "Cursor",
      email: "ana@example.com",
      adding_another: true,
    });
    renderWithLocale(<CodingAgentConnectPage />);

    expect(await screen.findByTestId("coding-agent-connect-adding-another")).toHaveProperty(
      "textContent",
      "You are adding another Cursor.",
    );
    expect(screen.getByTestId("coding-agent-connect-allow")).toBeTruthy();
    expect(document.body.textContent).not.toContain("cfag_");
  });

  it("refusing the visit grants nothing and the Coding agent has to start again", async () => {
    openVisit();
    renderWithLocale(<CodingAgentConnectPage />);
    fireEvent.click(await screen.findByTestId("coding-agent-connect-refuse"));

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(document.body.textContent).not.toContain("cfag_");
    expect(refuseCodingAgentAuthorization).toHaveBeenCalledWith("visit-1");
  });

  it("leaving the visit grants nothing and the Coding agent has to start again", async () => {
    openVisit();
    renderWithLocale(<CodingAgentConnectPage />);
    fireEvent.click(await screen.findByTestId("coding-agent-connect-leave"));

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(document.body.textContent).not.toContain("cfag_");
    expect(leaveCodingAgentAuthorization).toHaveBeenCalledWith("visit-1");
    expect(allowCodingAgentAuthorization).not.toHaveBeenCalled();
  });

  it("shows the ended visit when Allow is no longer possible", async () => {
    openVisit();
    renderWithLocale(<CodingAgentConnectPage />);
    const allow = await screen.findByTestId("coding-agent-connect-allow");
    vi.mocked(allowCodingAgentAuthorization).mockRejectedValueOnce(
      Object.assign(new Error("Start the Coding agent connect again."), { status: 400 }),
    );
    fireEvent.click(allow);

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByText("This Coding agent was not allowed. Try again.")).toBeNull();
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
  });

  it("keeps Allow when the failure is not a gone visit", async () => {
    openVisit();
    renderWithLocale(<CodingAgentConnectPage />);
    const allow = await screen.findByTestId("coding-agent-connect-allow");
    vi.mocked(allowCodingAgentAuthorization).mockRejectedValueOnce(
      Object.assign(new Error("This Coding agent was not allowed. Try again."), { status: 500 }),
    );
    fireEvent.click(allow);

    expect(await screen.findByText("This Coding agent was not allowed. Try again.")).toBeTruthy();
    expect(screen.queryByTestId("coding-agent-connect-ended")).toBeNull();
    expect(screen.getByTestId("coding-agent-connect-allow")).toBeTruthy();
  });

  it("shows nothing granted when the server will not open the visit", async () => {
    openVisit();
    vi.mocked(loadCodingAgentAuthorization).mockRejectedValueOnce(
      Object.assign(new Error("cfag_should_not_appear"), { status: 400 }),
    );
    renderWithLocale(<CodingAgentConnectPage />);

    const ended = await screen.findByTestId("coding-agent-connect-ended");
    expect(ended.textContent).toContain("Nothing was granted.");
    expect(ended.textContent).toContain("The Coding agent has to start the connect again.");
    expect(screen.queryByTestId("coding-agent-connect-allow")).toBeNull();
    expect(document.body.textContent).not.toContain("cfag_should_not_appear");
  });
});
