// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

import ForgesListPage from "./page";

const api = vi.hoisted(() => ({
  listForges: vi.fn().mockResolvedValue({
    items: [
      {
        public_id: "example",
        title: "Example roadmap",
        goal_id: null,
        created_at: "2026-12-01T00:00:00Z",
        is_active: false,
        skills: 7,
        validated: 2,
        study_pct: 40,
        last_milestone: null,
      },
    ],
  }),
  getMyProfile: vi.fn().mockResolvedValue(null),
  mintShareLink: vi.fn(),
  revokeShareLink: vi.fn(),
  revokeOneShareLink: vi.fn(),
  listShareLinks: vi.fn().mockResolvedValue([]),
  listStudyEvidence: vi.fn().mockResolvedValue({ evidence: [], previous: [] }),
  fetchSharePreview: vi.fn().mockResolvedValue({
    evidence: [],
    version: "v1",
    track: { id: "t", title: "My public title" },
    categories: [],
    nodes: [
      { node_id: "a", title: "Embeddings", status: "aprovado" },
      { node_id: "b", title: "Reranking", status: "recomendado" },
    ],
  }),
  absoluteAppUrl: (path: string) => `https://example.org${path}`,
}));

const LINK = {
  id: 9, token: "abc", path: "/share/abc",
  created_at: "2026-12-26T15:00:00Z", expires_at: "2027-01-02T15:00:00Z",
};

async function openMenu() {
  fireEvent.click(await screen.findByTestId("forge-overflow-example"));
}

async function openReview() {
  fireEvent.click(await screen.findByTestId("forge-share-example"));
}

async function createLink() {
  await openReview();
  const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Create and copy public link" });
  await waitFor(() => expect(confirm.disabled).toBe(false));
  fireEvent.click(confirm);
}

vi.mock("@/lib/api-client", () => api);
vi.mock("@/lib/use-email-identity", () => ({ useEmailIdentity: () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/auth", () => ({
  ProductEntryGate: ({ children }: { children: ReactNode }) => children,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ["en", /anyone with the link/i, /which skills are approved/i, "Cancel", "Create and copy public link"],
  ["pt-BR", /qualquer pessoa com o link/i, /quais estão aprovadas/i, "Cancelar", "Criar e copiar link público"],
] as const)("reviews public fields and defaults to seven days before sharing (%s)", async (
  locale, audience, approved, cancel, confirm,
) => {
  vi.stubGlobal("__cfLocale", locale);
  render(<ForgesListPage />);

  const trigger = await screen.findByTestId("forge-share-example");
  fireEvent.click(trigger);
  expect(api.mintShareLink).not.toHaveBeenCalled();
  const review = within(screen.getByRole("group"));
  expect(review.getByText(audience)).toBeTruthy();
  expect(review.getByText(approved)).toBeTruthy();
  expect(await review.findByText("My public title")).toBeTruthy();
  expect(review.getByText("Embeddings")).toBeTruthy();
  expect(review.getByText("Reranking")).toBeTruthy();
  expect(review.getByRole("button", { name: confirm })).toBeTruthy();
  const expiry = review.getByRole<HTMLSelectElement>("combobox");
  expect(Array.from(expiry.options, (option) => option.value)).toEqual(["1", "7", "30"]);
  expect(expiry.value).toBe("7");
  fireEvent.change(expiry, { target: { value: "1" } });
  fireEvent.click(review.getByRole("button", { name: cancel }));
  expect(screen.queryByRole("group")).toBeNull();
  expect(document.activeElement).toBe(trigger);

  fireEvent.click(trigger);
  const reopened = screen.getByRole<HTMLSelectElement>("combobox");
  expect(reopened.value).toBe("7");
  fireEvent.keyDown(reopened, { key: "Escape" });
  expect(screen.queryByRole("group")).toBeNull();
  expect(api.mintShareLink).not.toHaveBeenCalled();
});

it("gives the focus back when Escape closes the menu", async () => {
  render(<ForgesListPage />);
  const trigger = await screen.findByTestId("forge-overflow-example");
  fireEvent.click(trigger);
  screen.getByTestId("forge-resume-example").focus();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("keeps the address on screen when copying fails and revokes only that link", async () => {
  vi.stubGlobal("navigator", {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error("blocked")) },
  });
  api.mintShareLink.mockResolvedValue(LINK);
  render(<ForgesListPage />);
  await createLink();

  expect(await screen.findByText(/copying failed/)).toBeTruthy();
  const address = screen.getByRole<HTMLInputElement>("textbox", { name: "Public link address" });
  expect(address.value).toBe("https://example.org/share/abc");
  expect(api.mintShareLink).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Revoke this link" }));
  await waitFor(() => expect(screen.queryByTestId("share-receipt")).toBeNull());
  expect(api.revokeOneShareLink).toHaveBeenCalledWith("example", 9);
  expect(api.revokeShareLink).not.toHaveBeenCalled();
});

it("points to the active links when creation cannot be confirmed", async () => {
  api.mintShareLink.mockRejectedValue(new Error("timeout"));
  render(<ForgesListPage />);
  await createLink();
  expect((await screen.findByRole("alert")).textContent).toContain("It may be active");
  expect(screen.getByRole("link", { name: "Check your public links" }).getAttribute("href")).toBe("/privacy");
});

it("does not offer a link without a preview", async () => {
  api.fetchSharePreview.mockRejectedValueOnce(new Error("down"));
  render(<ForgesListPage />);
  await openReview();
  expect(await screen.findByText("Could not load the preview.")).toBeTruthy();
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Create and copy public link" }).disabled,
  ).toBe(true);
});

it("asks before revoking every link of a roadmap", async () => {
  api.revokeShareLink.mockResolvedValue({ revoked: 2 });
  render(<ForgesListPage />);
  await openMenu();
  fireEvent.click(screen.getByTestId("forge-revoke-example"));
  expect(api.revokeShareLink).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Revoke all links" }));
  expect(await screen.findByText("This roadmap has no active public links.")).toBeTruthy();
  expect(api.revokeShareLink).toHaveBeenCalledWith("example");
  await waitFor(() => expect(document.activeElement?.id).toBe("forge-overflow-example"));
});

it("warns about links that used to have no expiry", async () => {
  api.listShareLinks.mockResolvedValueOnce([
    { ...LINK, is_legacy: false, expires_at: "2026-12-28T15:00:00Z" },
    { ...LINK, id: 10, is_legacy: true, expires_at: "2027-01-25T15:00:00Z" },
  ]);
  render(<ForgesListPage />);
  const notice = await screen.findByTestId("legacy-links-notice");
  expect(notice.textContent).toContain("Jan 25, 2027");
});

it("includes only the evidence she ticks, hidden unless she says otherwise", async () => {
  api.mintShareLink.mockResolvedValue(LINK);
  api.listStudyEvidence.mockResolvedValueOnce({
    evidence: [
      { id: "e1", kind: "code", title: "My config", body: "key", node_id: "a", node_title: "Embeddings", sensitive: [{ kind: "secret", text: "sk-123" }] },
      { id: "e2", kind: "code", title: "Other", body: "y", node_id: "a", node_title: "Embeddings", sensitive: [] },
    ],
    previous: [],
  });
  render(<ForgesListPage />);
  await openReview();
  const mine = await screen.findByRole<HTMLInputElement>("checkbox", { name: /My config/ });
  expect(mine.checked).toBe(false);
  expect(screen.queryByTestId("sensitive-notice")).toBeNull();

  const preview = await api.fetchSharePreview("example");
  let show!: (value: unknown) => void;
  api.fetchSharePreview.mockReturnValueOnce(new Promise((resolve) => { show = resolve; }));
  fireEvent.click(mine);
  expect(screen.getByTestId("sensitive-notice").textContent).toContain("sk-123");
  // Never a link to something she has not seen yet.
  const create = screen.getByRole<HTMLButtonElement>("button", { name: "Create and copy public link" });
  expect(create.disabled).toBe(true);
  show({ ...preview, evidence: [{ kind: "code", title: "My config", body: "•••••", node_title: "Embeddings" }] });
  expect((await screen.findByTestId("share-evidence")).textContent).toContain("•••••");
  await waitFor(() => expect(create.disabled).toBe(false));
  fireEvent.click(create);
  await waitFor(() =>
    expect(api.mintShareLink).toHaveBeenLastCalledWith("example", 7, {
      evidence_ids: ["e1"], reveal_ids: [], preview_version: "v1",
    }),
  );
});

it("shows the new copy when the content changed after the preview", async () => {
  api.mintShareLink.mockRejectedValueOnce(Object.assign(new Error("changed"), { status: 409 }));
  render(<ForgesListPage />);
  await createLink();
  expect((await screen.findByRole("alert")).textContent).toContain("changed after the preview");
  await waitFor(() => expect(api.fetchSharePreview.mock.calls.length).toBeGreaterThan(1));
  const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Create and copy public link" });
  await waitFor(() => expect(confirm.disabled).toBe(false));
});

it("counts mastery and study apart on each roadmap", async () => {
  render(<ForgesListPage />);
  const row = within(await screen.findByTestId("forge-row-example"));
  expect(row.getByText("2 of 7 skills validated")).toBeTruthy();
  expect(row.getByRole("progressbar", { name: "Study progress" }).getAttribute("aria-valuenow")).toBe("40");
});
