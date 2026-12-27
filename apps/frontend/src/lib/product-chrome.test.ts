import { describe, expect, it } from "vitest";

import {
  isMarketingRoute,
  isResumeRoute,
  isShareRoute,
} from "./product-chrome";

describe("product chrome routes", () => {
  it("detects marketing routes", () => {
    expect(isMarketingRoute("/welcome")).toBe(true);
    expect(isMarketingRoute("/welcome/plg")).toBe(true);
    expect(isMarketingRoute("/")).toBe(false);
  });

  it("detects resume and share routes", () => {
    expect(isResumeRoute("/resume/abc123")).toBe(true);
    expect(isShareRoute("/share/abc123")).toBe(true);
    expect(isResumeRoute("/share/abc123")).toBe(false);
  });
});
