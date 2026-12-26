"use client";

import { useTranslations } from "next-intl";

import type { RoadmapNode } from "@/types/contracts";

/** The list a recipient sees. The owner reviews this same list before sharing. */
export function SharedRoadmapNodes({ nodes }: { nodes: RoadmapNode[] }) {
  const t = useTranslations("sharePrivacy");
  return (
    <ol className="space-y-3" data-testid="share-node-list">
      {nodes.map((node) => (
        <li key={node.node_id} className="rounded-md border border-border bg-surface px-4 py-3">
          <p className="break-words font-medium text-text-primary">{node.title}</p>
          {node.status === "aprovado" ? (
            <p className="mt-1 text-sm text-accent-mint">{t("approved")}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
