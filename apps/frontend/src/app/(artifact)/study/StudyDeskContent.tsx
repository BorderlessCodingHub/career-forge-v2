"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import { ChecklistProgress } from "@/components/roadmap";
import { EvidencePanel } from "@/components/study/EvidencePanel";
import { Button } from "@/components/ui";
import {
  downloadFundamentalsLab,
  getStudyDesk,
  patchRoadmapChecklist,
  saveStudyPosition,
} from "@/lib/api-client";
import { fundamentalsPath } from "@/lib/fundamentals";
import { buildReferenceViewerHref } from "@/lib/reference-viewer";
import { nodePath, nodeQuery } from "@/lib/study-path";
import { useTrailTitle } from "@/lib/trail-title";
import type {
  RoadmapChecklistItem,
  StudyDesk,
  StudyPosition,
  StudySection,
} from "@/types/contracts";

const SECTIONS: StudySection[] = ["practice", "concepts", "references", "evidence"];
const START: StudyPosition = { section: "practice", reference_id: null, focus: false };
const LINK = "font-medium text-text-primary underline underline-offset-4";

/** Without this, a reload would go back to the section of the link she came by. */
function forgetSection() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("section")) return;
  url.searchParams.delete("section");
  window.history.replaceState(window.history.state, "", url);
}

export default function StudyDeskContent() {
  const t = useTranslations("study");
  const trailTitle = useTrailTitle();
  const params = useSearchParams();
  const nodeParam = params.get("node");
  const roadmapParam = params.get("roadmap");
  // Read once. After that, the place she is in comes from her, not from the address.
  const asked = useRef(SECTIONS.find((item) => item === params.get("section")));

  const [desk, setDesk] = useState<StudyDesk | null>(null);
  const [position, setPosition] = useState<StudyPosition>(START);
  const [assistant, setAssistant] = useState<AssistantRole | null>(null);
  const [discussed, setDiscussed] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  const nodeId = desk?.node.node_id;
  const roadmapId = desk?.roadmap_id ?? null;

  const keep = useCallback(
    (where: { node_id: string; roadmap_id?: string | null }, next: StudyPosition) => {
      setPosition(next);
      void saveStudyPosition(where, next)
        .then(() => setUnsaved(false))
        .catch(() => setUnsaved(true));
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    setDesk(null);
    setFailed(false);
    void getStudyDesk(nodeParam, roadmapParam)
      .then((next) => {
        if (cancelled) return;
        setDesk(next);
        const saved = next.position ?? START;
        const section = asked.current;
        asked.current = undefined;
        forgetSection();
        keep(
          { node_id: next.node.node_id, roadmap_id: next.roadmap_id },
          section ? { ...saved, section } : saved,
        );
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [keep, nodeParam, roadmapParam]);

  // Her Coding agent may have ticked an exercise while she was in the editor.
  useEffect(() => {
    if (!nodeId) return;
    let cancelled = false;
    const refresh = () =>
      void getStudyDesk(nodeId, roadmapId)
        .then((next) => {
          if (!cancelled) setDesk(next);
        })
        .catch(() => undefined);
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
    };
  }, [nodeId, roadmapId]);

  // Focus mode hides the product bar. Leaving the page always brings it back.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-study-focus", position.focus);
    return () => document.documentElement.removeAttribute("data-study-focus");
  }, [position.focus]);

  if (failed || !desk) {
    return (
      <main className="studio-page" data-width="text" data-screen="study">
        <p role={failed ? "alert" : "status"} className="text-sm text-text-secondary">
          {t(failed ? "loadFailed" : "loading")}
        </p>
        {failed && (
          <Link href="/roadmap" className={`mt-4 inline-block text-sm ${LINK}`}>
            {t("backToTrail")}
          </Link>
        )}
      </main>
    );
  }

  const { node } = desk;
  // The Roadmap page shows the active one. It must not pass for this one.
  const elsewhere = roadmapId !== null && !desk.active;
  const where = { node_id: node.node_id, roadmap_id: roadmapId };
  const go = (section: StudySection) => keep(where, { ...position, section });

  async function toggle(type: "task" | "reference", item: RoadmapChecklistItem, done: boolean) {
    const updated = await patchRoadmapChecklist(node.node_id, {
      item_type: type,
      item_id: item.id,
      roadmap_id: roadmapId,
      done,
    });
    const next = updated.nodes.find((candidate) => candidate.node_id === node.node_id);
    if (next) setDesk((current) => current && { ...current, node: next });
  }

  return (
    <main className="studio-page" data-screen="study">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={elsewhere ? "/forges" : `/roadmap?node=${encodeURIComponent(node.node_id)}`}
          className="text-sm font-medium text-text-secondary hover:text-text-primary"
        >
          {t(elsewhere ? "backToTrails" : "backToTrail")}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            aria-pressed={position.focus}
            onClick={() => keep(where, { ...position, focus: !position.focus })}
            data-testid="study-focus"
          >
            {t(position.focus ? "focusOff" : "focusOn")}
          </Button>
          <Button variant="ghost" onClick={() => setAssistant("tutor")} data-testid="study-assistant">
            {t("assistant")}
          </Button>
        </div>
      </div>

      <header className="mt-6 max-w-2xl">
        <p className="studio-tag">{trailTitle(desk.roadmap_title)}</p>
        <h1 className="mt-3 text-[clamp(2rem,3.6vw,3.25rem)] text-text-primary [overflow-wrap:anywhere]">
          {node.title}
        </h1>
        <div className="mt-4">
          <ChecklistProgress variant="full" node={node} />
        </div>
      </header>

      {desk.paused_by && (
        <p className="mt-4 rounded-md border border-border bg-surface p-3 text-sm text-text-secondary">
          {t("paused", { title: desk.paused_by.node_title })}
        </p>
      )}
      {node.status === "bloqueado" && (
        <p className="mt-4 text-sm text-text-secondary">{t("locked")}</p>
      )}
      {unsaved && (
        <p role="status" className="mt-4 text-sm text-warning">
          {t("positionFailed")}
        </p>
      )}

      <nav
        aria-label={t("sections")}
        className="mt-6 grid grid-cols-2 gap-2 border-b border-border pb-4 sm:flex"
      >
        {SECTIONS.map((section) => (
          <button
            key={section}
            type="button"
            aria-current={position.section === section ? "true" : undefined}
            onClick={() => go(section)}
            className={`rounded-md border px-4 py-2 text-sm font-medium ${
              position.section === section
                ? "border-accent text-text-primary"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
            data-testid={`study-tab-${section}`}
          >
            {t(section)}
          </button>
        ))}
      </nav>

      <div className="mt-6 max-w-2xl" data-testid={`study-${position.section}`}>
        {position.section === "practice" && (
          <Practice desk={desk} onToggle={toggle} onRecord={() => go("evidence")} />
        )}
        {position.section === "concepts" && <Concepts desk={desk} />}
        {position.section === "references" && (
          <References desk={desk} last={position.reference_id} onToggle={toggle} />
        )}
        {/* Stays mounted, so an unsaved draft survives a look at another section. */}
        <div hidden={position.section !== "evidence"}>
          <EvidencePanel
            key={`${roadmapId}/${node.node_id}`}
            nodeId={node.node_id}
            roadmapId={roadmapId}
            onDiscuss={(id) => {
              setDiscussed(id);
              setAssistant("tutor");
            }}
          />
        </div>
      </div>

      <AssistantDrawer
        role={assistant}
        onRole={setAssistant}
        onClose={() => {
          setAssistant(null);
          setDiscussed(null);
        }}
        node={node}
        roadmapId={roadmapId}
        roadmapTitle={trailTitle(desk.roadmap_title)}
        evidenceId={discussed}
      />
    </main>
  );
}

type Toggle = (
  type: "task" | "reference",
  item: RoadmapChecklistItem,
  done: boolean,
) => Promise<void>;

function DoneBox({
  type,
  item,
  label,
  onToggle,
}: {
  type: "task" | "reference";
  item: RoadmapChecklistItem;
  label: string;
  onToggle: Toggle;
}) {
  const [pending, setPending] = useState(false);
  return (
    <input
      type="checkbox"
      aria-label={`${label}: ${item.title ?? item.outcome ?? ""}`}
      className="mt-1 h-4 w-4 shrink-0 accent-accent-mint"
      checked={item.done}
      disabled={pending}
      onChange={(event) => {
        setPending(true);
        void onToggle(type, item, event.target.checked)
          .catch(() => undefined)
          .finally(() => setPending(false));
      }}
      data-testid={`study-done-${item.id}`}
    />
  );
}

function Practice({
  desk,
  onToggle,
  onRecord,
}: {
  desk: StudyDesk;
  onToggle: Toggle;
  onRecord: () => void;
}) {
  const t = useTranslations("study");
  const { node } = desk;
  const [labFailed, setLabFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const situation = node.rationale || node.description;
  const lab = desk.chapters.find((chapter) => chapter.lab_available);
  const prompt = t("editorPrompt", { node: node.node_id });

  return (
    <div className="space-y-8">
      {situation && (
        <section>
          <h2 className="text-xl font-semibold text-text-primary">{t("situation")}</h2>
          <p className="mt-2 leading-7 text-text-secondary">{situation}</p>
        </section>
      )}
      <section>
        <h2 className="text-xl font-semibold text-text-primary">{t("tasks")}</h2>
        {node.tasks.length === 0 && (
          <p className="mt-2 text-sm leading-6 text-text-secondary" data-testid="study-own-exercise">
            {t("ownExercise", { goal: node.outcomes[0] ?? node.title })}
          </p>
        )}
        <ul className="mt-3 space-y-4">
          {node.tasks.map((task) => (
            <li key={task.id} className="flex gap-3">
              <DoneBox type="task" item={task} label={t("taskDone")} onToggle={onToggle} />
              <div className="min-w-0 text-sm leading-6 text-text-secondary [overflow-wrap:anywhere]">
                <p className="font-medium text-text-primary">{task.title ?? task.outcome}</p>
                {task.title && task.outcome && <p>{task.outcome}</p>}
                {task.evidence_prompt && <p>{t("taskShow", { prompt: task.evidence_prompt })}</p>}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={onRecord}>{t("record")}</Button>
          <Link
            href={nodePath("/validate", node.node_id, desk.roadmap_id)}
            className="rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary"
          >
            {t("assess")}
          </Link>
        </div>
      </section>
      {lab && (
        <section data-testid="study-lab">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("lab", { title: lab.title })}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">{t("labNote")}</p>
          <button
            type="button"
            className={`mt-2 text-sm ${LINK}`}
            onClick={() => {
              setLabFailed(false);
              void downloadFundamentalsLab(lab.goal_id, lab.section_id).catch(() =>
                setLabFailed(true),
              );
            }}
          >
            {t("labDownload")}
          </button>
          {labFailed && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {t("labFailed")}
            </p>
          )}
        </section>
      )}
      {desk.active && node.status !== "bloqueado" && node.tasks.length > 0 && (
        <details data-testid="study-editor">
          <summary className="cursor-pointer text-sm font-medium text-text-primary">
            {t("editor")}
          </summary>
          <p className="mt-2 text-sm text-text-secondary">{t("editorNote")}</p>
          <p className="mt-2 rounded-md border border-border bg-surface p-3 font-mono text-xs leading-5 text-text-primary [overflow-wrap:anywhere]">
            {prompt}
          </p>
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            <button
              type="button"
              className={LINK}
              onClick={() =>
                void navigator.clipboard
                  .writeText(prompt)
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false))
              }
            >
              {t(copied ? "copied" : "copy")}
            </button>
            <Link href="/coding-agent" className={LINK}>
              {t("editorManage")}
            </Link>
          </div>
        </details>
      )}
    </div>
  );
}

function Concepts({ desk }: { desk: StudyDesk }) {
  const t = useTranslations("study");
  const { node, chapters } = desk;
  const back = nodeQuery(node.node_id, desk.roadmap_id);
  const goalId = desk.goal_id ?? chapters[0]?.goal_id;
  return (
    <div className="space-y-8">
      {node.description && <p className="leading-7 text-text-secondary">{node.description}</p>}
      {node.outcomes.length > 0 && (
        <section>
          <h2 className="text-xl font-semibold text-text-primary">{t("outcomes")}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-text-secondary">
            {node.outcomes.map((outcome) => (
              <li key={outcome}>{outcome}</li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="text-xl font-semibold text-text-primary">{t("chapters")}</h2>
        {chapters.length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">{t("noChapters")}</p>
        ) : (
          <ul className="mt-3 space-y-3 text-sm" data-testid="study-chapters">
            {chapters.map((chapter) => (
              <li key={chapter.section_id}>
                <Link
                  href={`${fundamentalsPath(chapter.goal_id)}?${back}#${chapter.section_id}`}
                  className={LINK}
                >
                  {chapter.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {goalId && (
          <Link
            href={`${fundamentalsPath(goalId)}?${back}`}
            className="mt-4 inline-block text-sm font-medium text-text-secondary underline underline-offset-4"
          >
            {t("fullGuide")}
          </Link>
        )}
      </section>
    </div>
  );
}

function References({
  desk,
  last,
  onToggle,
}: {
  desk: StudyDesk;
  last?: string | null;
  onToggle: Toggle;
}) {
  const t = useTranslations("study");
  const { node } = desk;
  if (node.references.length === 0) {
    return <p className="text-sm text-text-secondary">{t("noReferences")}</p>;
  }
  return (
    <>
      <p className="text-sm text-text-secondary">{t("referencesNote")}</p>
      <ul className="mt-4 space-y-4">
        {node.references.map((reference) => (
          <li key={reference.id} className="flex gap-3 text-sm">
            <DoneBox
              type="reference"
              item={reference}
              label={t("markStudied")}
              onToggle={onToggle}
            />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              {reference.url ? (
                <Link
                  href={buildReferenceViewerHref(node.node_id, reference.id, {
                    roadmapId: desk.roadmap_id,
                    fromStudy: true,
                  })}
                  className={LINK}
                >
                  {reference.title ?? reference.url}
                </Link>
              ) : (
                <span className="text-text-primary">{reference.title}</span>
              )}
              {reference.id === last && (
                <p className="mt-1 text-text-secondary" data-testid="study-last-reference">
                  {t("lastReference")}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
