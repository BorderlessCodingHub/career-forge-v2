// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { PrivacyPanel } from "./PrivacyPanel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("withdraws optional email consent and preserves the last saved state on failure", async () => {
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/me/privacy")) {
      if (init.method === "PATCH") {
        if (fail) return new Response(null, { status: 503 });
        return Response.json({ study_reminders: JSON.parse(String(init.body)).study_reminders, deletion_requested_at: null });
      }
      return Response.json({ study_reminders: true, deletion_requested_at: null });
    }
    return Response.json({ items: [] });
  });
  render(<PrivacyPanel />);
  const toggle = await screen.findByRole("switch", { name: "Study reminders" });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(toggle);
  expect((await screen.findByRole("alert")).textContent).toContain("Could not save");
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  fail = false;
  fireEvent.click(toggle);
  expect(await screen.findByText("Study reminders are off.")).toBeTruthy();
  expect(toggle.getAttribute("aria-checked")).toBe("false");
});

it("shows when old links expire and withdraws only the selected link", async () => {
  vi.stubGlobal("__cfLocale", "pt-BR");
  const paths: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/me/privacy")) {
      return Response.json({ study_reminders: false, deletion_requested_at: null });
    }
    if (url.endsWith("/me/shares")) {
      return Response.json({ items: [12, 11].map((id) => ({
        id, forge_public_id: "a", forge_title: "RAG", created_at: "2026-12-12T15:00:00Z", expires_at: "2027-01-25T15:00:00Z", is_legacy: id === 11,
      })) });
    }
    if (init.method === "DELETE") {
      paths.push(new URL(url, "https://example.org").pathname);
      return Response.json({ revoked: 1 });
    }
    return new Response(null, { status: 404 });
  });
  render(<PrivacyPanel />);
  expect(await screen.findByText(/antes não tinha prazo/)).toBeTruthy();
  const revoke = screen.getByRole("button", { name: "Revogar link 11" });
  fireEvent.click(revoke);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar revogação" }));
  await screen.findByText("Link revogado.");
  expect(paths).toHaveLength(1);
  expect(paths[0]).toMatch(/\/me\/forges\/a\/shares\/11$/);
  expect(screen.queryByRole("button", { name: "Revogar link 11" })).toBeNull();
  expect(screen.getByRole("button", { name: "Revogar link 12" })).toBeTruthy();
});

it("keeps the link listed when revocation fails or is cancelled", async () => {
  let deletes = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/me/privacy")) {
      return Response.json({ study_reminders: false, deletion_requested_at: "2026-12-26T15:00:00Z" });
    }
    if (init.method === "DELETE") {
      deletes += 1;
      return new Response(null, { status: 503 });
    }
    return Response.json({ items: [
      { id: 7, forge_public_id: "a", forge_title: "RAG", created_at: "2026-12-12T15:00:00Z", expires_at: "2027-01-25T15:00:00Z", is_legacy: false },
    ] });
  });
  render(<PrivacyPanel />);
  const revoke = await screen.findByRole("button", { name: "Revoke link 7" });
  expect(screen.getByText(/account deletion request is registered/)).toBeTruthy();
  expect((screen.getByRole("switch") as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByText(/had no expiry/)).toBeNull();

  fireEvent.click(revoke);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(deletes).toBe(0);
  expect(document.activeElement).toBe(revoke);

  fireEvent.click(revoke);
  fireEvent.click(screen.getByRole("button", { name: "Confirm revocation" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Could not confirm");
  expect(deletes).toBe(1);
  expect(screen.getByRole("button", { name: "Revoke link 7" })).toBeTruthy();
});

it("lists links when reminders fail to load, and treats an already revoked link as gone", async () => {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/me/privacy")) return new Response(null, { status: 503 });
    if (init.method === "DELETE") return new Response(null, { status: 404 });
    return Response.json({ items: [
      { id: 7, forge_public_id: "a", forge_title: "RAG", created_at: "2026-12-12T15:00:00Z", expires_at: "2027-01-25T15:00:00Z", is_legacy: false },
    ] });
  });
  render(<PrivacyPanel />);
  expect(await screen.findByText("Could not load privacy settings.")).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "Revoke link 7" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm revocation" }));
  expect(await screen.findByText("Link revoked.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Revoke link 7" })).toBeNull();
});
