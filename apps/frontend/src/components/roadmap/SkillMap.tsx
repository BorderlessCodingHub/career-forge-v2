"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { mapZones } from "@/lib/roadmap-map";
import type { RoadmapCategory, RoadmapNode, RoadmapRecommendation } from "@/types/contracts";

import { SkillNode } from "./SkillNode";

type SkillMapProps = {
  categories: RoadmapCategory[];
  nodes: RoadmapNode[];
  selectedNodeId?: string | null;
  recommendation?: RoadmapRecommendation | null;
  onSelectNode?: (nodeId: string) => void;
};

export function SkillMap({
  categories,
  nodes,
  selectedNodeId,
  recommendation,
  onSelectNode,
}: SkillMapProps) {
  const tiles = useRef(new Map<string, HTMLLIElement>());
  const zones = useMemo(() => mapZones(categories, nodes), [categories, nodes]);
  const titles = useMemo(() => new Map(nodes.map((node) => [node.node_id, node.title])), [nodes]);

  useEffect(() => {
    if (!selectedNodeId) return;
    tiles.current.get(selectedNodeId)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [selectedNodeId]);

  return (
    <div
      className="relative rounded-card border border-border bg-[#110f17]"
      data-testid="skill-map"
    >
      <Connections nodes={nodes} tiles={tiles} selectedNodeId={selectedNodeId} />
      {zones.map((zone, index) => (
        <section
          key={zone.id}
          className="border-t border-border p-4 first-of-type:border-t-0 sm:p-5"
          aria-labelledby={`zone-${zone.id}`}
        >
          <h2
            id={`zone-${zone.id}`}
            className="mb-4 flex items-center gap-2 text-[11px] uppercase tracking-[0.06em] text-text-secondary"
          >
            <span className="font-mono text-text-muted">{String(index + 1).padStart(2, "0")}</span>
            {zone.label}
          </h2>
          <div className="space-y-4 sm:space-y-9">
            {zone.levels.map((level) => (
              <ul
                key={level[0].node_id}
                className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]"
                data-testid="map-level"
              >
                {level.map((node) => (
                  <li
                    key={node.node_id}
                    ref={(element) => {
                      if (element) tiles.current.set(node.node_id, element);
                      else tiles.current.delete(node.node_id);
                    }}
                    className="relative flex min-w-0"
                  >
                    <SkillNode
                      node={node}
                      needs={node.prerequisites.flatMap((id) => titles.get(id) ?? [])}
                      selected={selectedNodeId === node.node_id}
                      recommended={recommendation?.node_id === node.node_id}
                      onSelect={onSelectNode}
                    />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

type Edge = { id: string; path: string; lit: boolean };

/** Lines from each prerequisite. Each tile also names them, for screen readers and phones. */
function Connections({
  nodes,
  tiles,
  selectedNodeId,
}: {
  nodes: RoadmapNode[];
  tiles: React.MutableRefObject<Map<string, HTMLLIElement>>;
  selectedNodeId?: string | null;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [edges, setEdges] = useState<Edge[]>([]);

  const draw = useCallback(() => {
    const frame = svg.current?.getBoundingClientRect();
    if (!frame) return;
    setEdges(
      nodes.flatMap((node) =>
        node.prerequisites.flatMap((from) => {
          const start = tiles.current.get(from)?.getBoundingClientRect();
          const end = tiles.current.get(node.node_id)?.getBoundingClientRect();
          if (!start || !end || end.top <= start.bottom) return [];
          const x1 = start.left + start.width / 2 - frame.left;
          const x2 = end.left + end.width / 2 - frame.left;
          const y1 = start.bottom - frame.top;
          const y2 = end.top - frame.top;
          return [
            {
              id: `${from}-${node.node_id}`,
              path: `M${x1} ${y1}V${y2 - 14}H${x2}V${y2}`,
              lit: selectedNodeId === node.node_id || selectedNodeId === from,
            },
          ];
        }),
      ),
    );
  }, [nodes, selectedNodeId, tiles]);

  useEffect(() => {
    draw();
    if (!svg.current?.parentElement || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(draw);
    observer.observe(svg.current.parentElement);
    return () => observer.disconnect();
  }, [draw]);

  return (
    <svg
      ref={svg}
      className="pointer-events-none absolute inset-0 hidden h-full w-full sm:block"
      fill="none"
      aria-hidden
    >
      {[...edges]
        .sort((a, b) => Number(a.lit) - Number(b.lit))
        .map((edge) => (
          <path
            key={edge.id}
            d={edge.path}
            strokeWidth={edge.lit ? 2 : 1.5}
            className={edge.lit ? "stroke-accent-ink" : "stroke-[#4a4160]"}
          />
        ))}
    </svg>
  );
}

export function SkillMapSkeleton({ label }: { label: string }) {
  return (
    <div
      className="space-y-4 rounded-card border border-border p-5"
      aria-busy="true"
      aria-label={label}
      data-testid="skill-map-skeleton"
    >
      {[1, 3, 2].map((tiles, row) => (
        <div key={row} className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col">
          {Array.from({ length: tiles }, (_, tile) => (
            <div key={tile} className="h-28 animate-pulse rounded-node bg-surface" />
          ))}
        </div>
      ))}
    </div>
  );
}
