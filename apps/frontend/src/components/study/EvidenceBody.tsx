import type { EvidenceKind } from "@/types/contracts";

/** Her content as text. A link with a hidden part is not a link any more. */
export function EvidenceBody({ kind, body }: { kind: EvidenceKind; body: string }) {
  if (kind === "link" && /^https?:\/\//i.test(body) && !body.includes("•")) {
    return (
      <a
        href={body}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 block text-sm text-text-primary underline underline-offset-4 [overflow-wrap:anywhere]"
      >
        {body}
      </a>
    );
  }
  return (
    <p
      className={`mt-1 max-h-60 overflow-auto whitespace-pre-wrap text-sm text-text-secondary [overflow-wrap:anywhere] ${
        kind === "explanation" ? "" : "font-mono"
      }`}
    >
      {body}
    </p>
  );
}
