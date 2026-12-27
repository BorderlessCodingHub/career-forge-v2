"use client";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { EvidenceBody } from "@/components/study/EvidenceBody";
import type { SharedRoadmap } from "@/types/contracts";

/** What a recipient sees. The owner reviews this same content before sharing. */
export function SharedCopy({ copy }: { copy: SharedRoadmap }) {
  const t = useTranslations("sharePrivacy");
  const tk = useTranslations("study.kinds");
  return (
    <>
      <ol data-testid="share-node-list">
        {copy.nodes.map((node) => (
          <li key={node.node_id} className="ac-row">
            <div>
              <strong>{node.title}</strong>
            </div>
            {node.status === "aprovado" ? (
              <span className="ac-status">
                <CircleCheck className="h-[15px] w-[15px]" aria-hidden />
                {t("approved")}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {copy.evidence.length > 0 ? (
        <section className="mt-6" data-testid="share-evidence">
          <h2 className="text-lg">{t("evidence")}</h2>
          <ul className="mt-3 space-y-3">
            {copy.evidence.map((item, index) => (
              <li key={index} className="va-file">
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
