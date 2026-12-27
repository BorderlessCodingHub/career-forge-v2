import { describe, expect, it } from "vitest";

import { apiPrefixRewrites, fundamentalsJsonRewrites, studyApiRewrites } from "./api-proxy-rewrites.mjs";

describe("apiPrefixRewrites", () => {
  it("sends billing calls, including the Stripe webhook, to the backend", () => {
    const rewrites = apiPrefixRewrites("http://backend:8000/");

    expect(rewrites).toEqual(
      expect.arrayContaining([
        {
          source: "/billing",
          destination: "http://backend:8000/billing",
        },
        {
          source: "/billing/:path*",
          destination: "http://backend:8000/billing/:path*",
        },
      ]),
    );
  });

  it("sends Coding agent calls to the backend", () => {
    const rewrites = apiPrefixRewrites("http://backend:8000");

    expect(rewrites).toEqual(
      expect.arrayContaining([
        {
          source: "/agent",
          destination: "http://backend:8000/agent",
        },
        {
          source: "/agent/:path*",
          destination: "http://backend:8000/agent/:path*",
        },
        {
          source: "/oauth/:path*",
          destination: "http://backend:8000/oauth/:path*",
        },
        {
          source: "/mcp",
          destination: "http://backend:8000/mcp",
        },
        {
          source: "/.well-known/oauth-authorization-server",
          destination: "http://backend:8000/.well-known/oauth-authorization-server",
        },
        {
          source: "/.well-known/oauth-protected-resource",
          destination: "http://backend:8000/.well-known/oauth-protected-resource",
        },
      ]),
    );
  });

  it("does not send the Fundamentals page path to the API", () => {
    const sources = apiPrefixRewrites("http://backend:8000").map((rewrite) => rewrite.source);

    expect(sources).not.toContain("/fundamentals");
    expect(sources).not.toContain("/fundamentals/:path*");
  });
});

describe("fundamentalsJsonRewrites", () => {
  it("proxies the catalog, guide, and lab download, and leaves the page path alone", () => {
    expect(fundamentalsJsonRewrites("http://backend:8000/")).toEqual([
      {
        source: "/fundamentals",
        destination: "http://backend:8000/fundamentals",
      },
      {
        source: "/fundamentals/:goalId/guide",
        destination: "http://backend:8000/fundamentals/:goalId/guide",
      },
      {
        source: "/fundamentals/:goalId/sections/:sectionId/lab",
        destination: "http://backend:8000/fundamentals/:goalId/sections/:sectionId/lab",
      },
    ]);
  });
});

describe("studyApiRewrites", () => {
  it("proxies the API under /study and leaves the page path alone", () => {
    const sources = studyApiRewrites("http://backend:8000/").map((rewrite) => rewrite.source);
    expect(sources).toEqual([
      "/study/desk",
      "/study/position",
      "/study/evidence",
      "/study/evidence/:id",
    ]);
  });
});
