"use client";

import { useTranslations } from "next-intl";
import { ArrowUpRight, CircleCheck, Lock, RotateCcw } from "lucide-react";

import { getChecklistProgress } from "@/components/roadmap/ChecklistProgress";
import type { RoadmapNode } from "@/types/contracts";

import { useNodeStatusLabel } from "./node-status";

type SkillNodeProps = {
  node: RoadmapNode;
  number: number;
  /** Titles of the Nodes this one waits for. */
  needs?: string[];
  selected?: boolean;
  recommended?: boolean;
  onSelect?: (nodeId: string) => void;
};

function look(node: RoadmapNode) {
  if (node.review_recommended || node.status === "revisar") return { icon: RotateCcw, tone: "review" };
  if (node.status === "aprovado") return { icon: CircleCheck, tone: "done" };
  if (node.status === "bloqueado") return { icon: Lock, tone: "locked" };
  return { icon: ArrowUpRight, tone: "" };
}

export function SkillNode({
  node,
  number,
  needs = [],
  selected = false,
  recommended = false,
  onSelect,
}: SkillNodeProps) {
  const t = useTranslations("roadmap");
  const statusLabel = useNodeStatusLabel();
  const { total, completed } = getChecklistProgress(node);
  const next = recommended && !node.review_recommended;
  const status = next ? t("nextBadge") : statusLabel(node);
  const { icon: Icon, tone } = look(node);

  const title =
    total > 0 ? t("studyItems", { title: node.title, completed, total }) : node.title;
  const waits = needs.length > 0 ? t("needs", { skills: needs.join(", ") }) : null;

  return (
    <button
      type="button"
      data-testid={`roadmap-node-${node.node_id}`}
      data-status={node.status}
      aria-label={[title, status, waits].filter(Boolean).join(". ")}
      aria-pressed={selected}
      onClick={() => onSelect?.(node.node_id)}
      className={`st-tile ${tone}`}
      style={{ "--delay": `${(number - 1) * 65}ms` } as React.CSSProperties}
    >
      <span className="st-between">
        {String(number).padStart(2, "0")}
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
      </span>
      <strong className="[overflow-wrap:anywhere]">{node.title}</strong>
      <small data-testid={`roadmap-node-${node.node_id}-status`}>
        {status}
        {total > 0 ? ` · ${completed}/${total}` : null}
        {/* On a wide screen the lines are enough, except where the Node is blocked. */}
        {waits ? (
          <span
            data-needs
            className={`mt-1 block ${node.status === "bloqueado" ? "" : "min-[901px]:hidden"}`}
          >
            {waits}
          </span>
        ) : null}
      </small>
    </button>
  );
}
