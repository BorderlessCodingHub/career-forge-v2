"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Panel } from "@/components/account/parts";
import { ButtonLink } from "@/components/ui";
import { getRoadmap } from "@/lib/api-client";
import { useTrailTitle } from "@/lib/trail-title";
import type { RoadmapResponse } from "@/types/contracts";

/** What a connected agent reads: the active roadmap and the skill it would teach next. */
export function EditorPanel() {
  const t = useTranslations("codingAgent");
  const trailTitle = useTrailTitle();
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    getRoadmap()
      .then((data) => {
        if (!cancelled) setRoadmap(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!roadmap || roadmap.nodes.length === 0) return null;
  const next = roadmap.nodes.find((node) => node.node_id === roadmap.recommendation?.node_id);
  return (
    <Panel title={t("editorTitle")}>
      <div className="ac-terminal ac-code">
        <span className="studio-tag">{t("editorTrail")}</span>
        {trailTitle(roadmap.track.title)}
        {next ? (
          <>
            <hr />
            <span className="studio-tag">{t("editorNext")}</span>
            <b>{next.title}</b>
          </>
        ) : null}
      </div>
      <p className="ac-detail">{t("editorNote")}</p>
      <ButtonLink href="/roadmap" variant="quiet">
        {t("editorSee")}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </ButtonLink>
    </Panel>
  );
}
