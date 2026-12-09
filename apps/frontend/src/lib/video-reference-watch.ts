import { readString, removeItem, writeString } from "@/lib/session/storage";
import { youtubeVideoId } from "@/lib/reference-viewer";

export const VIDEO_REFERENCES_PENDING_KEY = "career-forge.video-references-pending";

export function markVideoReferencesPending(): void {
  writeString(VIDEO_REFERENCES_PENDING_KEY, "1", "local");
}

export function clearVideoReferencesPending(): void {
  removeItem(VIDEO_REFERENCES_PENDING_KEY, "local");
}

export function videoReferencesPending(): boolean {
  return readString(VIDEO_REFERENCES_PENDING_KEY, "local") === "1";
}

export function roadmapHasVideoReference(
  nodes: { references: { url?: string }[] }[],
): boolean {
  return nodes.some((node) =>
    node.references.some((item) => youtubeVideoId(item.url ?? "") !== null),
  );
}
