"use client";

import { ArrowUpRight, ChevronDown, ChevronUp, CircleCheck, Lock, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("roadmap");
  const tiles = useRef(new Map<string, HTMLLIElement>());
  const zones = useMemo(() => mapZones(categories, nodes), [categories, nodes]);
  const titles = useMemo(() => new Map(nodes.map((node) => [node.node_id, node.title])), [nodes]);

  const [folded, setFolded] = useState<string[]>([]);
  // The tiles are numbered in the order they appear.
  const order = useMemo(
    () => new Map(zones.flatMap((zone) => zone.nodes).map((node, index) => [node.node_id, index + 1])),
    [zones],
  );

  // Only a new choice opens a zone. Reading the Roadmap again leaves the map as she put it.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedNodeId) shown.current = null;
    if (!selectedNodeId || shown.current === selectedNodeId) return;
    // Her choice may come from outside the map, and be in a folded zone.
    const zone = zones.find((item) => item.nodes.some((node) => node.node_id === selectedNodeId));
    if (!zone) return;
    shown.current = selectedNodeId;
    setFolded((current) => current.filter((id) => id !== zone.id));
    tiles.current.get(selectedNodeId)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [selectedNodeId, zones]);

  return (
    <div className="min-w-0">
      <div className="st-schematic relative" data-testid="skill-map">
        <Connections nodes={nodes} tiles={tiles} selectedNodeId={selectedNodeId} />
        {zones.map((zone, index) => {
          const open = !folded.includes(zone.id);
          const Chevron = open ? ChevronUp : ChevronDown;
          return (
            <section key={zone.id} className="st-zone relative">
              <h2>
                <button
                  type="button"
                  className="st-zone-title"
                  aria-expanded={open}
                  aria-controls={`zone-${zone.id}`}
                  onClick={() =>
                    setFolded((current) =>
                      open ? [...current, zone.id] : current.filter((id) => id !== zone.id),
                    )
                  }
                >
                  {String(index + 1).padStart(2, "0")}
                  <span>{zone.label ?? t("stage")}</span>
                  <Chevron className="h-3.5 w-3.5" aria-hidden />
                </button>
              </h2>
              <div id={`zone-${zone.id}`} className="min-w-0">
                {open ? (
                  <ul className="st-tiles" data-testid="map-level">
                    {zone.nodes.map((node) => (
                      <li
                        key={node.node_id}
                        ref={(element) => {
                          if (element) tiles.current.set(node.node_id, element);
                          else tiles.current.delete(node.node_id);
                        }}
                        className="grid min-w-0"
                      >
                        <SkillNode
                          node={node}
                          number={order.get(node.node_id) ?? 0}
                          needs={node.prerequisites.flatMap((id) => titles.get(id) ?? [])}
                          selected={selectedNodeId === node.node_id}
                          recommended={recommendation?.node_id === node.node_id}
                          onSelect={onSelectNode}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <small>{t("skillCount", { count: zone.nodes.length })}</small>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <Legend review={nodes.some((node) => node.review_recommended || node.status === "revisar")} />
    </div>
  );
}

function Legend({ review }: { review: boolean }) {
  const t = useTranslations("roadmap");
  return (
    <div className="st-row st-legend">
      <span>
        <CircleCheck className="h-[15px] w-[15px]" aria-hidden /> {t("legendValidated")}
      </span>
      <span>
        <ArrowUpRight className="h-[15px] w-[15px]" aria-hidden /> {t("legendOpen")}
      </span>
      <span>
        <Lock className="h-[15px] w-[15px]" aria-hidden /> {t("legendLocked")}
      </span>
      {review ? (
        <span>
          <RotateCcw className="h-[15px] w-[15px]" aria-hidden /> {t("legendReview")}
        </span>
      ) : null}
    </div>
  );
}

/** Mostly downwards. A prerequisite in a later group sits below, and its line goes up. */
function connector(start: DOMRect, end: DOMRect, frame: DOMRect): string {
  const x1 = start.left + start.width / 2 - frame.left;
  const x2 = end.left + end.width / 2 - frame.left;
  const top = frame.top;
  if (end.top >= start.bottom) {
    return `M${x1} ${start.bottom - top}V${end.top - top - 14}H${x2}V${end.top - top}`;
  }
  if (end.bottom <= start.top) {
    return `M${x1} ${start.top - top}V${end.bottom - top + 14}H${x2}V${end.bottom - top}`;
  }
  // Side by side only when two Nodes wait for each other.
  const under = Math.max(start.bottom, end.bottom) - top;
  return `M${x1} ${start.bottom - top}V${under + 14}H${x2}V${end.bottom - top}`;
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
          if (!start || !end) return [];
          return [
            {
              id: `${from}-${node.node_id}`,
              path: connector(start, end, frame),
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
      className="pointer-events-none absolute inset-0 hidden h-full w-full min-[901px]:block"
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
            className={edge.lit ? "stroke-accent-ink" : "stroke-border"}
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
