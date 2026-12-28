import type { StudySection } from "@/types/contracts";

type Extra = { section?: StudySection; mode?: string; item?: string; from?: string };

/** The Node and its Roadmap, as every screen about a Node reads them. */
export function nodeQuery(nodeId: string, roadmapId?: string | null): URLSearchParams {
  const params = new URLSearchParams({ node: nodeId });
  if (roadmapId) params.set("roadmap", roadmapId);
  return params;
}

/** Address of a screen about one Node, on the Roadmap it belongs to. */
export function nodePath(
  screen: "/study" | "/validate" | "/reference",
  nodeId: string,
  roadmapId?: string | null,
  extra: Extra = {},
): string {
  const params = nodeQuery(nodeId, roadmapId);
  for (const [name, value] of Object.entries(extra)) if (value) params.set(name, value);
  return `${screen}?${params.toString()}`;
}

/** The map of this Node. On a Roadmap that is not the active one, the list of Roadmaps. */
export function mapPath(nodeId: string, elsewhere: boolean): string {
  return elsewhere ? "/forges" : `/roadmap?node=${encodeURIComponent(nodeId)}`;
}
