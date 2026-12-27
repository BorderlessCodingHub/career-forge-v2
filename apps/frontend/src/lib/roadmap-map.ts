import type { RoadmapCategory, RoadmapNode } from "@/types/contracts";

export type MapZone = { id: string; label: string; levels: RoadmapNode[][] };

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

/** The Roadmap as she sees it: Nodes on one level do not depend on each other. */
export function mapZones(categories: RoadmapCategory[], nodes: RoadmapNode[]): MapZone[] {
  const level = depths(nodes);
  const listed = new Set(categories.map((category) => category.id));
  const unlisted = Array.from(new Set(nodes.map((node) => node.category)))
    .filter((id) => !listed.has(id))
    .map((id) => ({ id, label: id }));

  return [...categories, ...unlisted].flatMap(({ id, label }) => {
    const own = nodes.filter((node) => node.category === id);
    if (own.length === 0) return [];
    const steps = Array.from(new Set(own.map((node) => level.get(node.node_id) ?? 0))).sort((a, b) => a - b);
    return [
      {
        id,
        label,
        levels: steps.map((step) => own.filter((node) => (level.get(node.node_id) ?? 0) === step)),
      },
    ];
  });
}
