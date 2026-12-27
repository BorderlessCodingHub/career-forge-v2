"use client";

import { useTranslations } from "next-intl";

import { EvidenceBody } from "@/components/study/EvidenceBody";
import type { SharedRoadmap } from "@/types/contracts";

/** What a recipient sees. The owner reviews this same content before sharing. */
export function SharedCopy({ copy }: { copy: SharedRoadmap }) {
  const t = useTranslations("sharePrivacy");
  const tk = useTranslations("study.kinds");
  return (
    <>
      <ol className="space-y-3" data-testid="share-node-list">
        {copy.nodes.map((node) => (
          <li key={node.node_id} className="rounded-md border border-border bg-surface px-4 py-3">
            <p className="break-words font-medium text-text-primary">{node.title}</p>
            {node.status === "aprovado" ? (
              <p className="mt-1 text-sm text-accent-mint">{t("approved")}</p>
            ) : null}
          </li>
        ))}
      </ol>
      {copy.evidence.length > 0 ? (
        <section className="mt-6" data-testid="share-evidence">
          <h2 className="text-base font-semibold text-text-primary">{t("evidence")}</h2>
          <ul className="mt-3 space-y-3">
            {copy.evidence.map((item, index) => (
              <li key={index} className="rounded-md border border-border bg-surface px-4 py-3">
                <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
                  {tk(item.kind)} · {item.node_title}
                </p>
                {item.title ? (
                  <p className="font-medium text-text-primary [overflow-wrap:anywhere]">{item.title}</p>
                ) : null}
                <EvidenceBody kind={item.kind} body={item.body} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
