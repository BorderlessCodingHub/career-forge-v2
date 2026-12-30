"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { getChecklistProgress } from "@/components/roadmap/ChecklistProgress";
import { useNodeStatusLabel } from "@/components/roadmap/node-status";
import { ProgressBar } from "@/components/studio";
import { Button, ButtonLink, DismissButton } from "@/components/ui";
import { getKnowledgeGaps } from "@/lib/api-client";
import { holdPage } from "@/lib/hold-page";
import { NARROW, useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { nodePath } from "@/lib/study-path";
import type { KnowledgeGapItem, RoadmapNode } from "@/types/contracts";

type NodeDrawerProps = {
  node: RoadmapNode | null;
  roadmapId?: string | null;
  /** Prerequisites she has not validated yet. */
  missing?: Pick<RoadmapNode, "node_id" | "title">[];
  /** Why this Node is on screen: where she stopped, or the recommendation. */
  reason?: { title: string; text?: string } | null;
  /** On a phone the panel is a sheet, and shows only after she picks a Node. */
  open: boolean;
  onClose: () => void;
  onSelect?: (nodeId: string) => void;
  onOpenTutor?: () => void;
  /** Goes to the recommended Node. Absent when this is the one. */
  onNext?: () => void;
};

/** One Node of the map: a panel beside it, or a sheet over it on a phone. */
export function NodeDrawer({
  node,
  roadmapId,
  missing = [],
  reason,
  open,
  onClose,
  onSelect,
  onOpenTutor,
  onNext,
}: NodeDrawerProps) {
  const t = useTranslations("roadmap");
  const statusLabel = useNodeStatusLabel();
  const panel = useRef<HTMLElement>(null);
  const sheet = useMediaQuery(NARROW) && open;
  const [gaps, setGaps] = useState<KnowledgeGapItem[]>([]);
  const nodeId = node?.node_id;
  const attempts = node?.mastery_score;

  useEffect(() => (sheet ? holdPage(panel.current) : undefined), [sheet]);

  useEffect(() => {
    if (!sheet) return;
    panel.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sheet, nodeId, onClose]);

  useEffect(() => {
    setGaps([]);
    if (!nodeId) return;
    let cancelled = false;
    void getKnowledgeGaps(nodeId, roadmapId)
      .then((items) => {
        if (!cancelled) setGaps(items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [nodeId, roadmapId, attempts]);

  if (!node) return null;

  const validated = node.status === "aprovado";
  const locked = node.status === "bloqueado";
  const { total, completed } = getChecklistProgress(node);
  const study = nodePath("/study", node.node_id, roadmapId);
  const validate = nodePath("/validate", node.node_id, roadmapId);

  return (
    <>
      {sheet ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={t("closeDetails")}
          className="st-shade"
          data-shade
          onClick={onClose}
          data-testid="node-drawer-backdrop"
        />
      ) : null}
      <aside
        ref={panel}
        tabIndex={-1}
        className={`st-panel st-detail st-stack outline-none ${open ? "is-open" : ""}`}
        data-testid="node-drawer"
        aria-labelledby="node-drawer-title"
        {...(sheet ? { role: "dialog", "aria-modal": true } : {})}
      >
        <div className="st-between">
          <p className="studio-tag">{reason?.title ?? t("selected")}</p>
          {sheet ? <DismissButton label={t("closeDetails")} onClick={onClose} /> : null}
        </div>
        <h2 id="node-drawer-title" className="[overflow-wrap:anywhere]">
          {node.title}
        </h2>
        {node.description ? <p>{node.description}</p> : null}
        {reason?.text ? <p className="text-sm">{reason.text}</p> : null}

        <p className="text-sm">
          {statusLabel(node)} ·{" "}
          <span data-testid="node-mastery">
            {validated ? t("masteryValidated", { score: node.mastery_score }) : t("masteryPending")}
          </span>
        </p>

        {locked && missing.length > 0 ? (
          <div className="st-deps">
            <small>{t("before")}</small>
            {missing.map((item) => (
              <Button
                key={item.node_id}
                type="button"
                variant="quiet"
                onClick={() => onSelect?.(item.node_id)}
              >
                {item.title}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            ))}
          </div>
        ) : null}

        {!locked && total > 0 ? (
          <div>
            <div className="st-between">
              <p>{t("studied")}</p>
              <strong>
                {completed} / {total}
              </strong>
            </div>
            <ProgressBar value={completed} max={total} label={t("studied")} />
          </div>
        ) : null}

        {gaps.length > 0 ? (
          <div data-testid="node-knowledge-gaps">
            <h3 className="st-notice text-sm">{t("focusLast")}</h3>
            <ul className="mt-2 space-y-2">
              {gaps.map((gap) => (
                <li key={gap.concept} className="text-sm">
                  <span className="font-bold text-text-primary">{gap.concept}</span>
                  {gap.suggested_remediation ? (
                    <p className="mt-0.5 text-text-secondary">{gap.suggested_remediation}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {locked ? (
          <>
            <p className="text-sm" data-testid="early-mastery-note">
              {t("earlyMastery")}
            </p>
            <ButtonLink href={validate} data-testid="validate-node-cta">
              {t("validateEarly")}
              <Sparkles className="h-4 w-4" aria-hidden />
            </ButtonLink>
            <ButtonLink href={study} variant="quiet" data-testid="study-node-cta">
              {t("study")}
            </ButtonLink>
            {onNext ? (
              <Button type="button" variant="quiet" onClick={onNext}>
                {t("goNext")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <ButtonLink href={study} data-testid="study-node-cta">
              {t(validated ? "revisit" : "open")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
            <ButtonLink href={validate} variant="quiet" data-testid="validate-node-cta">
              {t("validateSkill")}
              <Sparkles className="h-4 w-4" aria-hidden />
            </ButtonLink>
            {onOpenTutor ? (
              <Button
                type="button"
                variant="quiet"
                onClick={onOpenTutor}
                data-testid="open-tutor-drawer"
              >
                {t("tutorOpen")}
              </Button>
            ) : null}
          </>
        )}
      </aside>
    </>
  );
}
