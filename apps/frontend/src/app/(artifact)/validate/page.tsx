"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ProductEntryGate } from "@/components/auth";
import { PageHeading } from "@/components/studio";
import {
  AssessmentChooser,
  InterviewLoop,
  type AssessmentMode,
} from "@/components/validation";

const MODES: Record<string, AssessmentMode> = {
  practice: "practice",
  interview: "interview",
  challenge: "challenge",
  // Addresses from before the three were told apart.
  loop: "practice",
  quick: "interview",
};

function ValidatePageContent() {
  const t = useTranslations("assess");
  const searchParams = useSearchParams();
  const nodeId = searchParams.get("node");
  const roadmapId = searchParams.get("roadmap");
  const mode = MODES[searchParams.get("mode") ?? ""];

  if (!nodeId) {
    return (
      <main className="studio-page" data-width="text">
        <PageHeading className="mb-0" title={t("chooseTitle")} lead={t("selectNode")} />
        <Link
          href="/roadmap"
          className="mt-4 inline-block text-sm font-medium text-accent-ink hover:underline"
        >
          {t("backToTrail")}
        </Link>
      </main>
    );
  }

  if (!mode) {
    return (
      <AssessmentChooser
        backHref={`/roadmap?node=${encodeURIComponent(nodeId)}`}
        hrefFor={(next) => {
          const params = new URLSearchParams({ node: nodeId, mode: next });
          if (roadmapId) params.set("roadmap", roadmapId);
          return `/validate?${params.toString()}`;
        }}
      />
    );
  }

  return <InterviewLoop key={mode} nodeId={nodeId} mode={mode} roadmapId={roadmapId} />;
}

export default function ValidatePage() {
  return (
    <ProductEntryGate>
      <Suspense
        fallback={
          <p className="py-20 text-center text-sm text-text-muted animate-pulse">
            …
          </p>
        }
      >
        <ValidatePageContent />
      </Suspense>
    </ProductEntryGate>
  );
}
