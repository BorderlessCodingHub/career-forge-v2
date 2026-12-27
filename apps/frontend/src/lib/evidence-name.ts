import type { StudyEvidence } from "@/types/contracts";

/** Her title, or how the content starts. */
export function evidenceName(item: Pick<StudyEvidence, "title" | "body">): string {
  return item.title || item.body.slice(0, 60);
}
