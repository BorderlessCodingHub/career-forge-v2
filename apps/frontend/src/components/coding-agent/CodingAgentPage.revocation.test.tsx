// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { CodingAgentPage } from "./CodingAgentPage";

function showPermissions(onDelete: () => Response | Promise<Response>) {
  const credentials = [
    { id: "a", name: "Laptop", created_at: "2026-12-04T15:30:00Z" },
    { id: "b", name: "Desktop", created_at: "2026-12-04T16:45:00Z" },
  ];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/auth/session")) return Response.json({ external_id: "test-owner" });
    if (url.endsWith("/me/agent-credentials") && init?.credentials === "same-origin") {
      if (init.method === "DELETE") return onDelete();
      return Response.json({ credentials });
    }
    return new Response(null, { status: 404 });
  });
  render(<CodingAgentPage />);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("revokes all permissions only after confirmation and lets the learner cancel", async () => {
  const remove = vi.fn(() => new Response(null, { status: 204 }));
  showPermissions(remove);
  const revoke = await screen.findByRole("button", { name: "Revoke all" });
  fireEvent.click(revoke);
  const cancel = screen.getByRole("button", { name: "Cancel" });
  expect(document.activeElement).toBe(cancel);
  fireEvent.click(cancel);
  expect(document.activeElement).toBe(revoke);
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getAllByRole("button", { name: "Revoke" })).toHaveLength(2);

  fireEvent.click(revoke);
  fireEvent.click(screen.getByRole("button", { name: "Confirm revocation" }));
  expect((await screen.findByRole("status")).textContent).toBe("All credentials revoked.");
  expect(remove).toHaveBeenCalledOnce();
  expect(screen.queryByText("Laptop")).toBeNull();
  expect(screen.queryByText("Desktop")).toBeNull();
  expect(screen.queryByRole("button", { name: "Revoke all" })).toBeNull();
});

it("revokes all on retry and keeps the permissions visible after a failure in Portuguese", async () => {
  vi.stubGlobal("__cfLocale", "pt-BR");
  const remove = vi
    .fn(() => new Response(null, { status: 204 }))
    .mockReturnValueOnce(new Response(null, { status: 503 }));
  showPermissions(remove);
  fireEvent.click(await screen.findByRole("button", { name: "Revogar todas" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar revogação" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Não foi possível confirmar a revogação de todas as credenciais. Tente de novo.",
  );
  expect(screen.getByText("Laptop")).toBeTruthy();
  expect(screen.getByText("Desktop")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar revogação" }));
  expect((await screen.findByRole("status")).textContent).toBe(
    "Todas as credenciais foram revogadas.",
  );
  expect(screen.queryByRole("alert")).toBeNull();
});

it("revokes once and shows progress while waiting for confirmation from the server", async () => {
  let finish!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const remove = vi.fn(() => pending);
  showPermissions(remove);
  fireEvent.click(await screen.findByRole("button", { name: "Revoke all" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm revocation" }));
  const progress = screen.getByRole("button", { name: "Revoking…" });
  expect(progress).toHaveProperty("disabled", true);
  fireEvent.click(progress);
  expect(screen.getByText("Laptop")).toBeTruthy();
  finish(new Response(null, { status: 204 }));
  expect((await screen.findByRole("status")).textContent).toBe("All credentials revoked.");
  expect(remove).toHaveBeenCalledOnce();
});
