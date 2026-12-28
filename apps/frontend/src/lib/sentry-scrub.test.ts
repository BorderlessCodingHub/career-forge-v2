import { expect, it } from "vitest";

import { scrub } from "./sentry-scrub";

it("masks whoever-has-the-link addresses everywhere in a report", () => {
  const token = "Zx9_".repeat(10);
  const event = {
    user: { email: "x@example.com" },
    request: { url: `https://labs.example/career-forge/share/${token}?from=mail`, headers: { Referer: `/resume/${token}` } },
    breadcrumbs: [{ data: { to: `/account/confirm?token=${token}&x=1`, status: 404 } }],
    spans: [{ description: `GET /public/share/${token}`, data: { url: `/forge/1/stream?ticket=${token}` } }],
    transaction: "/share/[token]",
  };
  const sent = scrub(event);
  expect(JSON.stringify(sent)).not.toContain(token);
  expect(sent.user).toBeUndefined();
  expect(sent.transaction).toBe("/share/[token]");
  expect(sent.request.url).toBe("https://labs.example/career-forge/share/[hidden]?from=mail");
  expect(sent.breadcrumbs[0].data).toEqual({ to: "/account/confirm?token=[hidden]&x=1", status: 404 });
});
