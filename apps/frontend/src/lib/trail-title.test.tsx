// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useTrailTitle } from "./trail-title";

function Title({ stored }: { stored: string }) {
  return <p>{useTrailTitle()(stored)}</p>;
}

afterEach(() => {
  cleanup();
  delete (globalThis as { __cfLocale?: string }).__cfLocale;
});

describe("trail title", () => {
  it.each([
    ["Roadmap · agent-engineer", "Engenharia de agentes"],
    ["Agent Engineering", "Engenharia de agentes"],
    ["My team's assistant", "My team's assistant"],
    ["Roadmap · something-old", "something-old"],
  ])("shows %s as %s", (stored, shown) => {
    (globalThis as { __cfLocale?: string }).__cfLocale = "pt-BR";
    render(<Title stored={stored} />);
    expect(screen.getByText(shown)).toBeTruthy();
  });
});
