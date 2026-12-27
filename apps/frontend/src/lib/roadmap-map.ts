import type { RoadmapCategory, RoadmapNode } from "@/types/contracts";

/** The group the server gives to every Node of a forged Roadmap. */
const FORGED = "ai_generated";

export type MapZone = {
  id: string;
  /** The group all its Nodes share, when the Roadmap has more than one. */
  label: string | null;
  nodes: RoadmapNode[];
};

/** How many steps of prerequisites come before each Node. Nodes in a circle stop at the count. */
function depths(nodes: RoadmapNode[]): Map<string, number> {
  const level = new Map(nodes.map((node) => [node.node_id, 0]));
  for (let pass = 1; pass < nodes.length; pass += 1) {
    let settled = true;
    for (const node of nodes) {
      const before = node.prerequisites.flatMap((id) => level.get(id) ?? []);
      const depth = Math.min(Math.max(-1, ...before) + 1, nodes.length - 1);
      if (depth !== level.get(node.node_id)) {
        level.set(node.node_id, depth);
        settled = false;
      }
    }
    if (settled) break;
  }
  return level;
}

/** The Roadmap as she sees it: one zone for each level of prerequisites. */
export function mapZones(categories: RoadmapCategory[], nodes: RoadmapNode[]): MapZone[] {
  const level = depths(nodes);
  const labels = new Map(categories.map((category) => [category.id, category.label]));
  const steps = Array.from(new Set(level.values())).sort((a, b) => a - b);

  return steps.map((step) => {
    const own = nodes.filter((node) => level.get(node.node_id) === step);
    const [{ category }] = own;
    const shared = category !== FORGED && own.every((node) => node.category === category);
    return { id: `step-${step}`, label: shared ? (labels.get(category) ?? null) : null, nodes: own };
  });
}
