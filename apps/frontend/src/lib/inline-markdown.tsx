import type { ReactNode } from "react";

import { MathHtml } from "@/lib/math";

const SAFE_HREF = /^(https?:\/\/|\/|#)/i;

type InlinePiece =
  | { kind: "text"; value: string }
  | { kind: "code"; value: string }
  | { kind: "math"; value: string }
  | { kind: "bold"; value: string }
  | { kind: "italic"; value: string }
  | { kind: "link"; text: string; href: string };

function unescapeInline(text: string): string {
  return text.replace(/\\([\\`*_[\]()#+.!-])/g, "$1");
}

/** Split one markdown string into inline pieces (code, bold, italic, links). */
export function parseInlineMarkdown(text: string): InlinePiece[] {
  const pieces: InlinePiece[] = [];
  // Order matters: code → math → autolink → md link → bold+nested-italic → bold → italic.
  // (?<!\\) skips escaped markers. Nested () allowed in link hrefs.
  const pattern =
    /`([^`]+)`|\\\((.+?)\\\)|<(https?:\/\/[^>\s]+)>|\[([^\]]+)\]\(((?:[^()]|\([^()]*\))+)\)|\*\*([^*]*)\*([^*\n]+)\*\*\*|(?<!\\)\*\*([^*]+)\*\*|(?<!\\)\*([^*\n]+)\*/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) {
      pieces.push({
        kind: "text",
        value: unescapeInline(text.slice(cursor, match.index)),
      });
    }
    if (match[1] !== undefined) {
      pieces.push({ kind: "code", value: match[1] });
    } else if (match[2] !== undefined) {
      pieces.push({ kind: "math", value: match[2] });
    } else if (match[3] !== undefined) {
      pieces.push({ kind: "link", text: match[3], href: match[3] });
    } else if (match[4] !== undefined && match[5] !== undefined) {
      pieces.push({ kind: "link", text: match[4], href: match[5] });
    } else if (match[6] !== undefined && match[7] !== undefined) {
      // **prefix *inner*** → bold wrapping italic (shared closer)
      pieces.push({
        kind: "bold",
        value: `${match[6]}*${match[7]}*`,
      });
    } else if (match[8] !== undefined) {
      pieces.push({ kind: "bold", value: match[8] });
    } else if (match[9] !== undefined) {
      pieces.push({ kind: "italic", value: match[9] });
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    pieces.push({ kind: "text", value: unescapeInline(text.slice(cursor)) });
  }
  return pieces;
}

function renderPieces(
  pieces: InlinePiece[],
  keyPrefix: string,
  depth: number,
): ReactNode {
  if (pieces.length === 1 && pieces[0].kind === "text") {
    return pieces[0].value;
  }
  return pieces.map((piece, index) => {
    const key = `${keyPrefix}-${piece.kind}-${index}`;
    if (piece.kind === "code") {
      return (
        <code
          key={key}
          className="rounded bg-surface px-1 py-0.5 font-mono text-[0.9em] text-text-primary"
        >
          {piece.value}
        </code>
      );
    }
    if (piece.kind === "math") {
      return <MathHtml key={key} tex={piece.value} display={false} />;
    }
    if (piece.kind === "bold") {
      return (
        <strong key={key} className="font-semibold text-text-primary">
          {depth < 2
            ? renderPieces(parseInlineMarkdown(piece.value), key, depth + 1)
            : piece.value}
        </strong>
      );
    }
    if (piece.kind === "italic") {
      return (
        <em key={key}>
          {depth < 2
            ? renderPieces(parseInlineMarkdown(piece.value), key, depth + 1)
            : piece.value}
        </em>
      );
    }
    if (piece.kind === "link") {
      const label =
        depth < 2
          ? renderPieces(parseInlineMarkdown(piece.text), key, depth + 1)
          : piece.text;
      if (!SAFE_HREF.test(piece.href)) {
        return <span key={key}>{label}</span>;
      }
      const external = /^https?:\/\//i.test(piece.href);
      return (
        <a
          key={key}
          href={piece.href}
          className="text-accent-ink underline underline-offset-2"
          {...(external
            ? { target: "_blank", rel: "noopener noreferrer" }
            : {})}
        >
          {label}
        </a>
      );
    }
    return <span key={key}>{piece.value}</span>;
  });
}

/** Render inline markdown markers to React nodes. */
export function renderInlineMarkdown(text: string): ReactNode {
  return renderPieces(parseInlineMarkdown(text), "m", 0);
}
