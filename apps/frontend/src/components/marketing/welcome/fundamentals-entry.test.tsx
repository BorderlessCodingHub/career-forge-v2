// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Navbar } from "./Navbar";
import { WelcomeShell } from "./WelcomeShell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/welcome",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/user-session", () => ({
  hasEmailIdentity: () => true,
  loadEmailIdentitySession: async () => "user-ana",
  subscribeEmailIdentity: () => () => undefined,
}));

afterEach(cleanup);

describe("Fundamentals on Welcome", () => {
  it.each([
    ["bar", <Navbar key="bar" />],
    ["page", <WelcomeShell key="page" />],
  ])("has no entry in the %s", (_, node) => {
    render(<NextIntlClientProvider locale="en">{node}</NextIntlClientProvider>);
    expect(document.querySelector('a[href^="/fundamentals"]')).toBeNull();
  });
});
