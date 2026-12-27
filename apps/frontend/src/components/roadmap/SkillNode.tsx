"use client";

import { useTranslations } from "next-intl";
import { ArrowUpRight, CircleCheck, Lock, Pencil, RotateCcw, type LucideIcon } from "lucide-react";

import { ChecklistProgress, getChecklistProgress } from "@/components/roadmap/ChecklistProgress";
import type { RoadmapNode } from "@/types/contracts";

import { useNodeStatusLabel } from "./node-status";

type SkillNodeProps = {
  node: RoadmapNode;
  /** Titles of the Nodes this one waits for. */
  needs?: string[];
  selected?: boolean;
  recommended?: boolean;
  onSelect?: (nodeId: string) => void;
};

const STATUS: Record<string, { icon: LucideIcon; tone: string }> = {
  aprovado: { icon: CircleCheck, tone: "text-success" },
  bloqueado: { icon: Lock, tone: "text-text-muted" },
  revisar: { icon: RotateCcw, tone: "text-warning" },
  em_estudo: { icon: Pencil, tone: "text-accent-ink" },
};
const OPEN = { icon: ArrowUpRight, tone: "text-text-secondary" };

export function SkillNode({
  node,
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
  const { icon: Icon, tone } = STATUS[node.review_recommended ? "revisar" : node.status] ?? OPEN;

  const title =
    total > 0 ? t("studyItems", { title: node.title, completed, total }) : node.title;
  const waits = needs.length > 0 ? t("needs", { skills: needs.join(", ") }) : null;

  return (
    <button
      type="button"
      data-testid={`roadmap-node-${node.node_id}`}
      data-status={node.status}
      aria-label={[title, status, waits].filter(Boolean).join(". ")}
      onClick={() => onSelect?.(node.node_id)}
      className={`flex min-h-28 w-full min-w-0 flex-col rounded-node border p-3.5 text-left transition [overflow-wrap:anywhere] ${
        selected
          ? "border-accent-ink bg-surface-selected"
          : next
            ? "border-accent bg-surface-node hover:border-accent-ink"
            : node.status === "bloqueado"
              ? "border-border bg-surface hover:border-text-muted"
              : "border-border bg-surface-node hover:border-text-muted"
      }`}
    >
      <span
        className={`flex items-center gap-1.5 text-xs font-medium ${next && node.status !== "revisar" ? "text-accent-ink" : tone}`}
        data-testid={`roadmap-node-${node.node_id}-status`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {status}
      </span>
      <span
        className={`mt-2 text-base font-bold leading-snug ${
          node.status === "bloqueado" ? "text-text-secondary" : "text-text-primary"
        }`}
      >
        {node.title}
      </span>
      {waits && <span className="mt-1.5 text-xs leading-5 text-text-muted">{waits}</span>}
      {total > 0 && (
        <span
          className="mt-auto block pt-3"
          data-testid={`roadmap-node-${node.node_id}-checklist-progress`}
        >
          <ChecklistProgress variant="compact" node={node} />
        </span>
      )}
    </button>
  );
}
