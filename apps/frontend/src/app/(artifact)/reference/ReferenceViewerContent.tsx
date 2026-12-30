"use client";

import { ArrowRight, ArrowUpRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { BackLink, PageHeading } from "@/components/studio";
import { ButtonLink } from "@/components/ui";
import {
  getReferenceEmbedHosts,
  getRoadmap,
  patchRoadmapChecklist,
  recordRoadmapPresence,
  saveStudyPosition,
} from "@/lib/api-client";
import {
  buildReferenceViewerHref,
  getReferenceHostname,
  isEmbeddableReferenceUrl,
  REFERENCE_PREVIEW_SANDBOX,
  referencePreviewReferrerPolicy,
  referencePreviewSrc,
  resolveReferenceViewer,
} from "@/lib/reference-viewer";
import { useElsewhere } from "@/lib/hooks/useElsewhere";
import { mapPath, nodePath } from "@/lib/study-path";
import type { RoadmapResponse } from "@/types/contracts";

export default function ReferenceViewerContent() {
  const t = useTranslations("reference");
  const tStudy = useTranslations("study");
  const router = useRouter();
  const searchParams = useSearchParams();
  const nodeId = searchParams.get("node");
  const itemId = searchParams.get("item");
  const roadmapId = searchParams.get("roadmap");
  const fromStudy = searchParams.get("from") === "study";
  const elsewhere = useElsewhere(nodeId, roadmapId);
  const returnLabel = elsewhere ? tStudy("backToTrails") : t("returnToRoadmap");

  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [allowedDomains, setAllowedDomains] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"load" | "update" | null>(null);

  const resolved = useMemo(
    () => (roadmap ? resolveReferenceViewer(roadmap, nodeId, itemId) : null),
    [itemId, nodeId, roadmap],
  );

  useEffect(() => {
    if (!nodeId || !itemId) {
      router.replace("/roadmap");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void Promise.all([
      getRoadmap(roadmapId),
      getReferenceEmbedHosts().catch(() => []),
    ])
      .then(([data, liveAllowedDomains]) => {
        if (cancelled) return;
        if (!resolveReferenceViewer(data, nodeId, itemId)) {
          router.replace("/roadmap");
          return;
        }
        setRoadmap(data);
        setAllowedDomains(liveAllowedDomains);
        void recordRoadmapPresence();
        // Where she resumes. It does not mark the Reference as studied.
        void saveStudyPosition(
          { node_id: nodeId, roadmap_id: roadmapId },
          { section: "references", reference_id: itemId },
        ).catch(() => undefined);
      })
      .catch(() => {
        if (!cancelled) {
          setError("load");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [itemId, nodeId, roadmapId, router]);

  async function toggleDone(done: boolean) {
    if (!resolved) return;
    setPending(true);
    setError(null);
    try {
      const updated = await patchRoadmapChecklist(resolved.node.node_id, {
        item_type: "reference",
        item_id: resolved.reference.id,
        roadmap_id: roadmap?.roadmap_id,
        done,
      });
      setRoadmap(updated);
    } catch {
      setError("update");
    } finally {
      setPending(false);
    }
  }

  if (loading || (!resolved && !error)) {
    return (
      <main className="studio-page" data-screen="reference-viewer">
        <p role="status">{t("loading")}</p>
      </main>
    );
  }

  if (error || !resolved) {
    return (
      <main
        className="studio-page"
        data-width="text"
        data-screen="reference-viewer"
      >
        <PageHeading
          title={t("unavailable")}
          lead={error === "update" ? t("failedToUpdate") : t("failedToLoad")}
        />
        <ButtonLink href={nodeId ? mapPath(nodeId, elsewhere) : "/roadmap"}>
          {returnLabel}
        </ButtonLink>
      </main>
    );
  }

  const { node, reference, references } = resolved;
  const canEmbed = isEmbeddableReferenceUrl(reference.url, allowedDomains);
  const previewSrc = referencePreviewSrc(reference.url);
  const previewReferrerPolicy = referencePreviewReferrerPolicy(reference.url);
  const sourceHostname = getReferenceHostname(reference.url);
  const lead = reference.outcome?.trim() || (canEmbed ? null : t("previewUnavailable"));
  const backHref = fromStudy
    ? nodePath("/study", node.node_id, roadmapId, { section: "references" })
    : mapPath(node.node_id, elsewhere);
  const title = reference.title ?? t("fallbackTitle");

  const heading = (
    <>
      <BackLink href={backHref} data-testid="reference-return-to-node">
        {fromStudy ? t("returnToStudy") : returnLabel}
      </BackLink>
      <p className="studio-tag">
        {t("eyebrow")} / {node.title}
      </p>
      <h1 className="st-title [overflow-wrap:anywhere]">{title}</h1>
      {lead ? <p className="st-copy">{lead}</p> : null}
      {sourceHostname ? (
        <p className="mt-3 text-sm" data-testid="reference-source-host">
          {t("source", { host: sourceHostname })}
        </p>
      ) : null}
      <div className="st-row mt-7">
        <a
          href={reference.url}
          target="_blank"
          rel="noopener noreferrer"
          data-button={canEmbed ? "ghost" : "primary"}
          data-testid="reference-escape-hatch"
        >
          {t("openOriginal")}
          <ExternalLink aria-hidden className="h-[17px] w-[17px]" />
        </a>
      </div>
    </>
  );

  const guide = (
    <section className="st-panel st-stack">
      <h2>{t("moreInNode")}</h2>
      <label className="st-check cursor-pointer">
        <input
          type="checkbox"
          className="mt-0.5 h-[23px] w-[23px] shrink-0 accent-accent-mint"
          checked={reference.done}
          disabled={pending}
          onChange={(event) => void toggleDone(event.target.checked)}
          data-testid={`reference-viewer-done-${reference.id}`}
        />
        <strong>{t("markStudied")}</strong>
      </label>
      <ul>
        {references.map((candidate) => (
          <li key={candidate.id} className="st-check">
            {candidate.url ? (
              <Link
                href={buildReferenceViewerHref(node.node_id, candidate.id, { roadmapId, fromStudy })}
                aria-current={candidate.id === reference.id ? "page" : undefined}
                className="st-check-link aria-[current]:text-accent-ink"
                data-testid={`reference-sibling-${candidate.id}`}
              >
                <span className="[overflow-wrap:anywhere]">
                  {candidate.title ?? t("fallbackTitle")}
                  {candidate.done && (
                    <span className="mt-1 block text-xs text-accent-mint">{t("studied")}</span>
                  )}
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
            ) : (
              <span>{candidate.title ?? t("fallbackTitle")}</span>
            )}
          </li>
        ))}
      </ul>
      <ButtonLink href={nodePath("/study", node.node_id, roadmapId)} variant="ghost">
        {t("resumeNode")}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </ButtonLink>
    </section>
  );

  if (!canEmbed) {
    return (
      <main
        className="studio-page st-split"
        data-screen="reference-viewer"
        data-testid="reference-viewer"
      >
        <div data-testid="reference-source-card">{heading}</div>
        {guide}
      </main>
    );
  }

  return (
    <main
      className="studio-page"
      data-width="wide"
      data-screen="reference-viewer"
      data-testid="reference-viewer"
    >
      {heading}
      <div className="mt-8 grid items-start gap-6 min-[901px]:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="st-panel overflow-hidden !p-0">
          <p className="border-b border-border px-5 py-3 text-xs">{t("previewBySource")}</p>
          <iframe
            key={reference.id}
            src={previewSrc}
            title={reference.title ?? t("previewTitle")}
            className="h-[70vh] min-h-[32rem] w-full bg-white"
            sandbox={REFERENCE_PREVIEW_SANDBOX}
            referrerPolicy={previewReferrerPolicy}
            data-testid="reference-preview"
          />
        </section>
        {guide}
      </div>
    </main>
  );
}
