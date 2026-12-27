import { useTranslations } from "next-intl";

import type { RoadmapNode } from "@/types/contracts";

/** The words for a Node's status. The card and the drawer read the same ones. */
export function useNodeStatusLabel(): (
  node: Pick<RoadmapNode, "status" | "review_recommended">,
) => string {
  const t = useTranslations("roadmap");
  const labels: Record<string, string> = {
    bloqueado: t("statusBlocked"),
    recomendado: t("statusOpen"),
    em_estudo: t("statusStudying"),
    validar: t("statusOpen"),
    aprovado: t("statusValidated"),
    revisar: t("statusReview"),
  };
  return (node) =>
    node.review_recommended
      ? t("statusValidatedReview")
      : (labels[node.status] ?? node.status);
}
