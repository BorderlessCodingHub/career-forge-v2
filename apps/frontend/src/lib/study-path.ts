import type { StudySection } from "@/types/contracts";

type Extra = { section?: StudySection; mode?: string; item?: string; from?: string };

/** Address of a screen about one Node, on the Roadmap it belongs to. */
export function nodePath(
  screen: "/study" | "/validate" | "/reference",
  nodeId: string,
  roadmapId?: string | null,
  extra: Extra = {},
): string {
  const params = new URLSearchParams({ node: nodeId });
  if (roadmapId) params.set("roadmap", roadmapId);
  for (const [name, value] of Object.entries(extra)) if (value) params.set(name, value);
  return `${screen}?${params.toString()}`;
}
