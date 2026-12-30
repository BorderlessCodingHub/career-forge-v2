import { nodePath } from "@/lib/study-path";
import type {
  RoadmapChecklistItem,
  RoadmapNode,
  RoadmapResponse,
} from "@/types/contracts";

// `allow-same-origin` gives the framed source its own origin back: without it a
// storage-dependent docs site boots into an opaque origin and dies. Safe only
// because the allowlist refuses hosts covering our own origin (embed_allowlist).
export const REFERENCE_PREVIEW_SANDBOX =
  "allow-forms allow-popups allow-same-origin allow-scripts";
export const REFERENCE_PREVIEW_REFERRER_POLICY = "no-referrer";
export const YOUTUBE_PREVIEW_REFERRER_POLICY = "strict-origin-when-cross-origin";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function youtubeHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "youtu.be" ||
    host.endsWith(".youtu.be") ||
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtube-nocookie.com" ||
    host.endsWith(".youtube-nocookie.com")
  );
}

export function youtubeVideoId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (!youtubeHost(url.hostname)) return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (host === "youtu.be" || host.endsWith(".youtu.be")) {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }

  if (url.pathname === "/watch") {
    const id = url.searchParams.get("v") ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }

  const embedded = url.pathname.match(/^\/(?:embed|shorts)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
  return embedded?.[1] ?? null;
}

export function referencePreviewSrc(value: string): string {
  const id = youtubeVideoId(value);
  if (!id) return value;
  return `https://www.youtube.com/embed/${id}`;
}

export function referencePreviewReferrerPolicy(
  value: string,
): "no-referrer" | "strict-origin-when-cross-origin" {
  return youtubeVideoId(value)
    ? YOUTUBE_PREVIEW_REFERRER_POLICY
    : REFERENCE_PREVIEW_REFERRER_POLICY;
}

export type ResolvedReferenceViewer = {
  node: RoadmapNode;
  reference: RoadmapChecklistItem & { url: string };
  references: RoadmapChecklistItem[];
};

export function buildReferenceViewerHref(
  nodeId: string,
  itemId: string,
  { roadmapId, fromStudy = false }: { roadmapId?: string | null; fromStudy?: boolean } = {},
): string {
  return nodePath("/reference", nodeId, roadmapId, {
    item: itemId,
    from: fromStudy ? "study" : undefined,
  });
}

export function resolveReferenceViewer(
  roadmap: RoadmapResponse,
  nodeId: string | null,
  itemId: string | null,
): ResolvedReferenceViewer | null {
  if (!nodeId || !itemId) return null;

  const node = roadmap.nodes.find((candidate) => candidate.node_id === nodeId);
  if (!node) return null;

  const reference = node.references.find((candidate) => candidate.id === itemId);
  if (!reference || !hasSafeReferenceUrl(reference)) return null;

  return { node, reference, references: node.references };
}

export function getReferenceHostname(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isEmbeddableReferenceUrl(
  value: string,
  allowedDomains: readonly string[],
): boolean {
  if (!isSafeReferenceUrl(value)) return false;

  const hostname = getReferenceHostname(value).toLowerCase().replace(/\.$/, "");
  if (!hostname) return false;

  return allowedDomains.some((domain) => {
    const normalizedDomain = domain
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.$/, "");
    if (!normalizedDomain) return false;
    return hostname === normalizedDomain || hostname.endsWith(`.${normalizedDomain}`);
  });
}

function hasSafeReferenceUrl(
  reference: RoadmapChecklistItem,
): reference is RoadmapChecklistItem & { url: string } {
  return Boolean(reference.url && isSafeReferenceUrl(reference.url));
}

function isSafeReferenceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
