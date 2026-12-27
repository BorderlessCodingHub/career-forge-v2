// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it } from "vitest";

import { asksToSignIn, newTrailPath, rememberReturnPath, takeReturnPath } from "./entry";

beforeEach(() => {
  process.env.NEXT_PUBLIC_BASE_PATH = "/career-forge";
  sessionStorage.clear();
});
afterEach(() => {
  delete process.env.NEXT_PUBLIC_BASE_PATH;
  window.history.replaceState(null, "", "/");
});

it.each([
  ["", false], ["new=1", false], ["new=start&goal=llm-evals", true],
  ["signin=1", true], ["account=signup", true], ["oauth=failed", true],
])("reads whether %s asks for an account", (search, asks) => {
  expect(asksToSignIn(new URLSearchParams(search))).toBe(asks);
});

it("returns once to where she was going, without the marks of the sign-in", () => {
  window.history.replaceState(null, "", "/career-forge/?new=start&goal=llm-evals&oauth=failed");
  rememberReturnPath();
  expect(takeReturnPath()).toBe(newTrailPath("llm-evals"));
  expect(takeReturnPath()).toBe("/");
  window.history.replaceState(null, "", "/career-forge/study?node=a");
  rememberReturnPath();
  expect(takeReturnPath()).toBe("/study?node=a");
});

it.each(["https://evil.example", "//evil.example", "/\\evil.example"])("never leaves the site for %s", (path) => {
  sessionStorage.setItem("career-forge.return-to", path);
  expect(takeReturnPath()).toBe("/");
});
