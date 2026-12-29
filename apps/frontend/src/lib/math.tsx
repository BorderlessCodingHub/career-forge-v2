import katex from "katex";
import type { ReactNode } from "react";

/** Render TeX from git-owned chapter markdown. Invalid TeX stays visible as the source. */
export function MathHtml({
  tex,
  display,
}: {
  tex: string;
  display: boolean;
}): ReactNode {
  const html = katex.renderToString(tex, {
    displayMode: display,
    throwOnError: false,
    strict: "ignore",
  });
  if (display) {
    return (
      <div
        className="st-math overflow-x-auto py-1 text-text-primary"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return (
    <span className="st-math" dangerouslySetInnerHTML={{ __html: html }} />
  );
}
