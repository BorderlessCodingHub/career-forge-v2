"use client";

import { useTranslations } from "next-intl";
import { CircleCheck, Lock } from "lucide-react";

import { ChecklistProgress, getChecklistProgress } from "@/components/roadmap/ChecklistProgress";
import type { RoadmapNode } from "@/types/contracts";

type SkillNodeProps = {
  node: RoadmapNode;
  selected?: boolean;
  recommended?: boolean;
  onSelect?: (nodeId: string) => void;
};

export function SkillNode({ node, selected = false, recommended = false, onSelect }: SkillNodeProps) {
  const t = useTranslations("roadmap");
  const isReview = node.status === "revisar";
  const { total: checklistTotal, completed: checklistCompleted } = getChecklistProgress(node);
  const showChecklistProgress = checklistTotal > 0;

  const statusLabels: Record<string, string> = {
    bloqueado: t("statusBlocked"),
    recomendado: t("statusOpen"),
    em_estudo: t("statusStudying"),
    validar: t("statusOpen"),
    aprovado: t("statusValidated"),
    revisar: t("reviewBadge"),
  };
  const status = node.review_recommended
    ? t("statusPassedReview")
    : recommended
      ? t("nextBadge")
      : (statusLabels[node.status] ?? node.status);
  const StatusIcon =
    node.status === "bloqueado" ? Lock : node.status === "aprovado" ? CircleCheck : null;

  const ariaLabel = `${
    showChecklistProgress
      ? t("studyItems", {
          title: node.title,
          completed: checklistCompleted,
          total: checklistTotal,
        })
      : node.title
  } ${status}`;

  return (
    <button
      type="button"
      data-testid={`roadmap-node-${node.node_id}`}
      data-status={node.status}
      aria-label={ariaLabel}
      onClick={() => onSelect?.(node.node_id)}
      className={`w-full min-w-0 max-w-[260px] rounded-node border px-3 py-3 [overflow-wrap:anywhere] sm:px-4 text-left transition-all ${
        isReview
          ? "border-warning bg-warning/10 shadow-[0_0_24px_rgba(245,158,11,0.25)]"
          : selected
            ? "border-accent bg-surface-node/90 shadow-[0_0_24px_var(--accent-glow)]"
            : "border-accent/35 bg-surface-node/70 hover:border-accent/60"
      }`}
    >
      <p className="text-sm font-semibold text-text-primary">{node.title}</p>
      <p
        className={`mt-1 flex items-center gap-1 text-xs font-medium ${
          isReview || node.review_recommended
            ? "text-warning"
            : node.status === "aprovado"
              ? "text-success"
              : recommended
                ? "text-accent-mint"
                : "text-text-secondary"
        }`}
        data-testid={`roadmap-node-${node.node_id}-status`}
      >
        {StatusIcon && <StatusIcon className="h-3 w-3 shrink-0" aria-hidden />}
        {status}
      </p>
      <p className="mt-1 line-clamp-2 text-xs text-text-secondary">{node.description}</p>
      {showChecklistProgress && (
        <div
          className="mt-2"
          data-testid={`roadmap-node-${node.node_id}-checklist-progress`}
        >
          <ChecklistProgress variant="compact" node={node} />
        </div>
      )}
    </button>
  );
}
