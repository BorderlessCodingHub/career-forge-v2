/** @vitest-environment jsdom */

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { parseInlineMarkdown, renderInlineMarkdown } from "./inline-markdown";

describe("inline markdown", () => {
  it("parses bold, italic, code, and links", () => {
    expect(
      parseInlineMarkdown(
        'It has **not been given** the *"Orion"* runbook and `docs/index`. See [lab](https://example.com/lab).',
      ),
    ).toEqual([
      { kind: "text", value: "It has " },
      { kind: "bold", value: "not been given" },
      { kind: "text", value: " the " },
      { kind: "italic", value: '"Orion"' },
      { kind: "text", value: " runbook and " },
      { kind: "code", value: "docs/index" },
      { kind: "text", value: ". See " },
      { kind: "link", text: "lab", href: "https://example.com/lab" },
      { kind: "text", value: "." },
    ]);
  });

  it("renders markers as HTML without leaking asterisks", () => {
    const { container } = render(
      <>{renderInlineMarkdown("A **bold** and *italic* word with `code`.")}</>,
    );
    expect(container.textContent).toBe("A bold and italic word with code.");
    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelector("em")?.textContent).toBe("italic");
    expect(container.querySelector("code")?.textContent).toBe("code");
    expect(container.textContent).not.toContain("**");
    expect(container.textContent).not.toContain("*italic*");
  });

  it("drops unsafe link schemes", () => {
    const { container } = render(
      <>{renderInlineMarkdown("[x](javascript:alert(1))")}</>,
    );
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toBe("x");
  });

  it("renders code nested inside bold", () => {
    const { container } = render(
      <>{renderInlineMarkdown("Use **string `body`** in the schema.")}</>,
    );
    expect(container.querySelector("strong")?.textContent).toBe("string body");
    expect(container.querySelector("strong code")?.textContent).toBe("body");
    expect(container.textContent).not.toContain("`body`");
  });

  it("renders bold wrapping italic with a shared *** closer", () => {
    const { container } = render(
      <>
        {renderInlineMarkdown(
          "**Robertson (2009), *BM25 and Beyond***: further reading.",
        )}
      </>,
    );
    expect(container.querySelector("strong em")?.textContent).toBe(
      "BM25 and Beyond",
    );
    expect(container.textContent).not.toContain("***");
    expect(container.textContent).toContain("further reading.");
  });

  it("renders angle-bracket autolinks and keeps escaped asterisks literal", () => {
    const { container } = render(
      <>
        {renderInlineMarkdown(
          "\\*Note* see <https://example.com/doc> for details.",
        )}
      </>,
    );
    expect(container.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com/doc",
    );
    expect(container.textContent).toContain("*Note*");
    expect(container.textContent).not.toContain("\\*");
  });

  it("keeps italic inside link labels as one link", () => {
    const pieces = parseInlineMarkdown(
      "See [*Late Chunking*](https://arxiv.org/abs/2409.04701).",
    );
    expect(pieces).toEqual([
      { kind: "text", value: "See " },
      {
        kind: "link",
        text: "*Late Chunking*",
        href: "https://arxiv.org/abs/2409.04701",
      },
      { kind: "text", value: "." },
    ]);
    const { container } = render(
      <>
        {renderInlineMarkdown(
          "See [*Late Chunking*](https://arxiv.org/abs/2409.04701).",
        )}
      </>,
    );
    expect(container.querySelector("a")?.getAttribute("href")).toBe(
      "https://arxiv.org/abs/2409.04701",
    );
    expect(container.querySelector("a em")?.textContent).toBe("Late Chunking");
    expect(container.textContent).not.toContain("*Late");
  });
});
