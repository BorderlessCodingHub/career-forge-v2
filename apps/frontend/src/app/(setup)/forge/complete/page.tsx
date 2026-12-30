"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { ProductEntryGate } from "@/components/auth";
import { SkillMap } from "@/components/roadmap";
import { PageHeading } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import {
  absoluteAppUrl,
  emailResumeLink,
  getRoadmap,
  listForges,
  mintResumeLink,
} from "@/lib/api-client";
import { getForgeGraph, type ForgeGraphNode } from "@/lib/forge-session";
import { getMotivation } from "@/lib/onboarding-session";
import { nodeQuery } from "@/lib/study-path";
import type { RoadmapNode } from "@/types/contracts";

/** The map reads a saved Node. A new one has no study or evidence yet. */
function toMapNode(node: ForgeGraphNode, index: number): RoadmapNode {
  return {
    node_id: node.node_id,
    title: node.title ?? node.node_id,
    category: "ai_generated",
    description: "",
    icon: "",
    side: "left",
    sort_order: index,
    prerequisites: node.prerequisites ?? [],
    outcomes: [],
    rubric: [],
    status: node.status,
    mastery_score: node.mastery_score,
    tasks: [],
    references: [],
    checklist_completed: 0,
    checklist_total: 0,
  };
}

function ForgeCompleteContent() {
  const t = useTranslations("forge");
  const router = useRouter();
  const [aim, setAim] = useState("");
  const [graph, setGraph] = useState<ForgeGraphNode[] | null>(null);
  const [graphChecked, setGraphChecked] = useState(false);
  const [resumeUrl, setResumeUrl] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [emailSendBusy, setEmailSendBusy] = useState(false);
  const [emailSendError, setEmailSendError] = useState<string | null>(null);
  const [resumePublicId, setResumePublicId] = useState<string | null>(null);
  const resumeMintedRef = useRef(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    setAim(getMotivation());
    const loaded = getForgeGraph();
    if (loaded?.length) {
      setGraph(loaded);
      setGraphChecked(true);
      return;
    }
    let cancelled = false;
    void getRoadmap()
      .then((roadmap) => {
        if (cancelled) return;
        const nodes: ForgeGraphNode[] = roadmap.nodes.map((node) => ({
          node_id: node.node_id,
          title: node.title,
          status: node.status,
          mastery_score: node.mastery_score,
          priority: node.priority,
          rationale: node.rationale,
          prerequisites: node.prerequisites,
        }));
        if (nodes.length) {
          setGraph(nodes);
        } else {
          setGraph(null);
        }
      })
      .catch(() => {
        if (!cancelled) setGraph(null);
      })
      .finally(() => {
        if (!cancelled) setGraphChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!graph?.length) return;
    if (resumeMintedRef.current) return;
    resumeMintedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const { items } = await listForges();
        const target = items.find((item) => item.is_active) ?? items[0];
        if (!target) {
          if (!cancelled) {
            setResumeError(t("resumeUnavailable"));
          }
          return;
        }
        const minted = await mintResumeLink(target.public_id);
        if (!cancelled) {
          setResumePublicId(target.public_id);
          setResumeUrl(absoluteAppUrl(minted.path));
        }
      } catch (err) {
        if (!cancelled) {
          setResumeError(
            err instanceof Error ? err.message : t("mintFailed"),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [graph, t]);

  const nodes = useMemo(() => (graph ?? []).map(toMapNode), [graph]);

  if (!graphChecked) {
    return (
      <main className="studio-page" data-width="text">
        <p className="text-text-secondary">{t("loadingTrail")}</p>
      </main>
    );
  }

  if (!graph?.length) {
    return (
      <main className="studio-page" data-width="text">
        <p className="text-text-secondary">{t("noGraph")}</p>
        <Link href="/forge" className="mt-4 inline-block text-accent-ink">
          {t("backToForge")}
        </Link>
      </main>
    );
  }

  return (
    <main className="studio-page st-reveal" data-width="wide" data-screen="forge-reveal">
      <PageHeading
        eyebrow={t("revealEyebrow")}
        title={t("revealTitle")}
        lead={aim || t("revealLead")}
        actions={
          <ButtonLink href="/roadmap" data-testid="forge-to-roadmap">
            {t("exploreTrail")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </ButtonLink>
        }
      />
      <div className="st-map-grid">
        <SkillMap
          categories={[]}
          nodes={nodes}
          onSelectNode={(nodeId) => router.push(`/roadmap?${nodeQuery(nodeId).toString()}`)}
        />
        <aside
          className="st-panel st-stack"
          data-testid="forge-resume-copy"
        >
          <h2>{t("saveResume")}</h2>
          <p className="text-sm text-text-secondary">{t("resumeHint")}</p>
          {resumeUrl ? (
            <div className="st-stack">
              <div className="st-stack">
                <code className="block truncate rounded bg-bg px-2 py-1 text-xs text-text-secondary">
                  {resumeUrl}
                </code>
                <Button
                  variant="ghost"
                  data-testid="forge-resume-copy-btn"
                  onClick={() => {
                    void navigator.clipboard.writeText(resumeUrl).then(() => {
                      setCopied(true);
                    });
                  }}
                >
                  {copied ? t("copied") : t("copyResume")}
                </Button>
              </div>
              {resumePublicId ? (
                <div className="space-y-1">
                  <Button
                    variant="ghost"
                    data-testid="forge-resume-email-btn"
                    disabled={emailSendBusy || emailSent}
                    onClick={() => {
                      void (async () => {
                        setEmailSendBusy(true);
                        setEmailSendError(null);
                        try {
                          const res = await emailResumeLink(resumePublicId);
                          setEmailSent(true);
                          setResumeUrl(absoluteAppUrl(res.path));
                        } catch (err) {
                          setEmailSendError(
                            err instanceof Error
                              ? err.message
                              : t("emailFailed"),
                          );
                        } finally {
                          setEmailSendBusy(false);
                        }
                      })();
                    }}
                  >
                    {emailSent
                      ? t("emailSent")
                      : emailSendBusy
                        ? t("sending")
                        : t("emailLink")}
                  </Button>
                  {emailSendError ? (
                    <p
                      className="text-sm text-danger"
                      data-testid="forge-resume-email-error"
                    >
                      {emailSendError}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-sm text-text-secondary">
              {resumeError ?? t("preparingResume")}
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}

export default function ForgeCompletePage() {
  return (
    <ProductEntryGate>
      <ForgeCompleteContent />
    </ProductEntryGate>
  );
}
