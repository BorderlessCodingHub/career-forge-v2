// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { getCvAttachment, getCvSignals, setCvAttachment, setCvSignals } from "@/lib/onboarding-session";

import { PrivacyPanel } from "./PrivacyPanel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const NEW_BLOCKS: Record<string, unknown> = {
  "/me/privacy/cv": { confirmed: null, waiting: null },
  "/me/conversations": { items: [] },
};

type Handler = (path: string, init: RequestInit) => Response | null;

/** The API: what each test answers first, then an account with nothing kept. */
function api(handler: Handler) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = new URL(url, "https://example.org").pathname.replace(/^.*(?=\/me\/)/, "");
    const mine = handler(path, init);
    if (mine) return mine;
    if (path === "/me/privacy") return Response.json(settings());
    return Response.json(NEW_BLOCKS[path] ?? { items: [] });
  });
}

function settings(change = {}) {
  return {
    study_reminders: false, deletion_requested_at: null, deletion_completed_at: null,
    deletion_within_days: null, backups_kept_days: null, ...change,
  };
}

it("withdraws optional email consent and preserves the last saved state on failure", async () => {
  let fail = true;
  api((url, init) => {
    if (url.endsWith("/me/privacy")) {
      if (init.method === "PATCH") {
        if (fail) return new Response(null, { status: 503 });
        return Response.json({ study_reminders: JSON.parse(String(init.body)).study_reminders, deletion_requested_at: null });
      }
      return Response.json({ study_reminders: true, deletion_requested_at: null });
    }
    return null;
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
  api((url, init) => {
    if (url.endsWith("/me/privacy")) {
      return Response.json({ study_reminders: false, deletion_requested_at: null });
    }
    if (url.includes("/me/privacy/") || url.endsWith("conversations")) return null;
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
  api((url, init) => {
    if (url.endsWith("/me/privacy")) {
      return Response.json({ study_reminders: false, deletion_requested_at: "2026-12-26T15:00:00Z" });
    }
    if (init.method === "DELETE") {
      deletes += 1;
      return new Response(null, { status: 503 });
    }
    if (url !== "/me/shares") return null;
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
  api((url, init) => {
    if (url.endsWith("/me/privacy")) return new Response(null, { status: 503 });
    if (init.method === "DELETE") return new Response(null, { status: 404 });
    if (url !== "/me/shares") return null;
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

it("removes one résumé detail or all of them, and says when that fails", async () => {
  setCvAttachment({ filename: "cv.pdf", size: 1, mimeType: "application/pdf", dataBase64: "x" });
  expect(window.sessionStorage.getItem("career-forge.cv-attachment")).toBeNull();
  let confirmed: ReturnType<typeof getCvSignals> = {
    skills: ["Python", "Excel"], roles: ["Analyst"], years_hint: "3-5", education: [], evidence_snippets: [],
  };
  setCvSignals(confirmed);
  let fail = true;
  api((path, init) => {
    if (path !== "/me/privacy/cv") return null;
    if (init.method === "PUT") {
      if (fail) return new Response(null, { status: 503 });
      confirmed = JSON.parse(String(init.body));
    }
    if (init.method === "DELETE") {
      confirmed = null;
      return new Response(null, { status: 204 });
    }
    return Response.json({ confirmed, waiting: null });
  });
  render(<PrivacyPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Excel" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Could not remove");
  expect(screen.getByText("Excel")).toBeTruthy();
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Remove Excel" }));
  await waitFor(() => expect(screen.queryByText("Excel")).toBeNull());
  expect(screen.getByText("Python")).toBeTruthy();
  expect(getCvSignals()?.skills ?? []).not.toContain("Excel");

  expect(screen.getByText("3–5 years")).toBeTruthy();
  const all = () => screen.getByRole("button", { name: "Delete all résumé data" });
  fireEvent.click(all());
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(document.activeElement).toBe(all());
  fireEvent.click(all());
  fireEvent.click(screen.getByRole("button", { name: "Delete data" }));
  expect(await screen.findByText("No résumé information is kept.")).toBeTruthy();
  expect(getCvAttachment()).toBeNull();
});

it("deletes one conversation, then all of them, each after asking", async () => {
  const deleted: string[] = [];
  api((path, init) => {
    if (!path.startsWith("/me/conversations")) return null;
    if (init.method === "DELETE") {
      deleted.push(decodeURIComponent(path));
      return new Response(null, { status: 204 });
    }
    return Response.json({ items: ["one", "two", "three"].map((id) => ({
      id, assistant: "tutor", roadmap_title: "RAG", node_title: `Skill ${id}`, messages: 2, last_at: "2026-12-26T15:00:00Z",
    })) });
  });
  render(<PrivacyPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete conversation with Tutor Skill two" }));
  expect(deleted).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Delete conversation" }));
  expect(await screen.findByText("Conversation deleted.")).toBeTruthy();
  expect(screen.getAllByTestId("conversation-row")).toHaveLength(2);

  fireEvent.click(screen.getByRole("button", { name: "Delete all conversations" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete all" }));
  expect(await screen.findByText("You have no saved conversations.")).toBeTruthy();
  expect(deleted).toEqual(["/me/conversations/two", "/me/conversations"]);
});

it("explains why the export waits for an open assessment", async () => {
  api((path) => (path === "/me/export" ? new Response(null, { status: 409 }) : null));
  render(<PrivacyPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "Download my data" }));
  expect((await screen.findByRole("alert")).textContent).toContain("official assessment open");
});

it("says what a deletion does before she confirms, and admits a term nobody set", async () => {
  let posts = 0;
  let shares = 0;
  api((path, init) => {
    if (path === "/me/shares") shares += 1;
    if (path !== "/me/privacy/deletion-request") return null;
    posts += 1;
    expect(JSON.parse(String(init.body))).toEqual({ confirm: true });
    return Response.json(settings({ deletion_requested_at: "2026-12-26T15:00:00Z" }));
  });
  render(<PrivacyPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "Request account deletion" }));
  expect(screen.getByText(/Public links, authorized coding agents/)).toBeTruthy();
  expect(screen.getByText(/evidence and conversations\. The term is not set yet/)).toBeTruthy();
  expect(screen.getByText(/The term for backups is not set yet/)).toBeTruthy();
  expect(posts).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Confirm deletion request" }));
  expect(await screen.findByText(/waiting for the data to be erased/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Request account deletion" })).toBeNull();
  // Her links were withdrawn, so the list is read again.
  await waitFor(() => expect(shares).toBe(2));
});

it("shows the terms once the team sets them", async () => {
  api((path) =>
    path === "/me/privacy"
      ? Response.json(settings({ deletion_within_days: 30, backups_kept_days: 1 }))
      : null,
  );
  render(<PrivacyPanel />);
  expect(await screen.findByText(/This is finished within/)).toBeTruthy();
  expect(screen.getByText(/Backups are kept for up to/)).toBeTruthy();
  expect(screen.queryByText(/not set yet/)).toBeNull();
});

it("shows what waits for review apart from what she confirmed", async () => {
  const some = { skills: ["Python"], roles: [], years_hint: null, education: [], evidence_snippets: [] };
  let confirmed: typeof some | null = some;
  api((path, init) => {
    if (path !== "/me/privacy/cv") return null;
    if (init.method === "PUT") confirmed = null;
    return Response.json({ confirmed, waiting: { ...some, skills: ["Newer"] } });
  });
  render(<PrivacyPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Python" }));
  await waitFor(() => expect(screen.queryByTestId("cv-signals")).toBeNull());
  expect(screen.getByText(/waiting for your review/)).toBeTruthy();
  expect(screen.queryByText("Newer")).toBeNull();
});

it("shows a receipt instead of pending controls once the data was erased", async () => {
  api((url) => url === "/me/privacy" ? Response.json(settings({
    deletion_requested_at: "2026-12-24T15:00:00Z",
    deletion_completed_at: "2026-12-26T15:00:00Z",
  })) : null);
  render(<PrivacyPanel />);
  expect(await screen.findByText(/Your learner data was erased on/)).toBeTruthy();
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.queryByRole("button", { name: "Request account deletion" })).toBeNull();
});

it("keeps a new review when she removes a detail of the old résumé", async () => {
  const old = { skills: ["Python", "Excel"], roles: [], years_hint: null, education: [], evidence_snippets: [] };
  const newer = { ...old, skills: ["Kotlin"] };
  setCvSignals(newer);
  api((path, init) => {
    if (path !== "/me/privacy/cv") return null;
    const confirmed = init.method === "PUT" ? { ...old, skills: ["Python"] } : old;
    return Response.json({ confirmed, waiting: newer });
  });
  render(<PrivacyPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Excel" }));
  await waitFor(() => expect(screen.queryByText("Excel")).toBeNull());
  expect(getCvSignals()).toEqual(newer);
});

it("lets her read an old conversation before deciding to delete it", async () => {
  api((path) => {
    if (path === "/me/conversations") {
      return Response.json({ items: [{
        id: "tutor.archive.r1", assistant: "tutor", archived: true, node_id: "rag", node_title: "Chunking",
        messages: 2, last_at: "2026-11-26T15:00:00Z",
      }] });
    }
    if (path === "/me/conversations/tutor.archive.r1") {
      return Response.json({ messages: [
        { role: "user", content: "old question" }, { role: "assistant", content: "old answer" },
      ] });
    }
    return null;
  });
  render(<PrivacyPanel />);
  expect(await screen.findByText("From before conversations were kept by roadmap")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Read conversation with Tutor Chunking" }));
  expect(await screen.findByText("old answer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close conversation with Tutor Chunking" }));
  expect(screen.queryByText("old answer")).toBeNull();
});
