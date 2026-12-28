"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Download,
  Focus,
  PanelLeft,
  PenLine,
  Sparkles,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import { MiniBench } from "@/components/bench";
import { BackLink, ProgressBar } from "@/components/studio";
import { EvidencePanel } from "@/components/study/EvidencePanel";
import { Button, ButtonLink } from "@/components/ui";
import {
  downloadFundamentalsLab,
  getStudyDesk,
  patchRoadmapChecklist,
  saveStudyPosition,
} from "@/lib/api-client";
import { fundamentalsPath } from "@/lib/fundamentals";
import { buildReferenceViewerHref } from "@/lib/reference-viewer";
import { machineOf } from "@/lib/studio-art";
import { mapPath, nodePath, nodeQuery } from "@/lib/study-path";
import { useTrailTitle } from "@/lib/trail-title";
import type {
  RoadmapChecklistItem,
  StudyDesk,
  StudyPosition,
  StudySection,
} from "@/types/contracts";

const SECTIONS: StudySection[] = ["practice", "concepts", "references", "evidence"];
const START: StudyPosition = { section: "practice", reference_id: null, focus: false };

const two = (value: number) => String(value).padStart(2, "0");

/** Letters belong to what she writes, never to a shortcut. */
const WRITING = "input:not([type=checkbox],[type=radio]),textarea,select,[contenteditable]";

/** Without this, a reload would go back to the section of the link she came by. */
function forgetSection() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("section")) return;
  url.searchParams.delete("section");
  window.history.replaceState(window.history.state, "", url);
}

export default function StudyDeskContent() {
  const t = useTranslations("study");
  const tBench = useTranslations("bench");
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
  /** The activity whose mark was not saved. */
  const [unmarked, setUnmarked] = useState<string | null>(null);
  const [outline, setOutline] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const turned = useRef(false);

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

  // F enters and leaves focus mode. Escape only leaves it.
  useEffect(() => {
    if (!nodeId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const leave = event.key === "Escape" && position.focus;
      if (!leave && event.key.toLowerCase() !== "f") return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(`${WRITING},[data-inline-confirm],[aria-modal]`)) return;
      event.preventDefault();
      keep({ node_id: nodeId, roadmap_id: roadmapId }, { ...position, focus: !position.focus });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [keep, nodeId, position, roadmapId]);

  // The buttons are at the foot of the text. The next step starts at its top.
  useEffect(() => {
    if (!turned.current) return;
    turned.current = false;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: "center" });
  }, [position.section]);

  if (failed || !desk) {
    return (
      <main className="studio-page" data-width="text" data-screen="study">
        <p role={failed ? "alert" : "status"}>{t(failed ? "loadFailed" : "loading")}</p>
        {failed && (
          <BackLink href="/roadmap" className="mt-4">
            {t("backToTrail")}
          </BackLink>
        )}
      </main>
    );
  }

  const { node } = desk;
  // The Roadmap page shows the active one. It must not pass for this one.
  const elsewhere = roadmapId !== null && !desk.active;
  const where = { node_id: node.node_id, roadmap_id: roadmapId };
  const go = (section: StudySection) => keep(where, { ...position, section });
  const turn = (section: StudySection) => {
    turned.current = true;
    go(section);
  };
  const step = SECTIONS.indexOf(position.section);
  const previous = SECTIONS[step - 1];
  const next = SECTIONS[step + 1];
  const beside = assistant !== null;
  const validate = nodePath("/validate", node.node_id, roadmapId);
  const headings: Record<StudySection, string> = {
    practice: node.title,
    concepts: t("conceptsTitle", { title: node.title }),
    references: t("referencesTitle"),
    evidence: t("evidenceTitle"),
  };

  async function toggle(type: "task" | "reference", item: RoadmapChecklistItem, done: boolean) {
    setUnmarked(null);
    try {
      const updated = await patchRoadmapChecklist(node.node_id, {
        item_type: type,
        item_id: item.id,
        roadmap_id: roadmapId,
        done,
      });
      const next = updated.nodes.find((candidate) => candidate.node_id === node.node_id);
      if (next) setDesk((current) => current && { ...current, node: next });
    } catch {
      setUnmarked(item.id);
    }
  }

  return (
    <main
      className={`studio-page st-desk ${beside ? "has-assistant" : ""} ${outline ? "has-outline" : ""}`}
      data-width="wide"
      data-screen="study"
    >
      <div className="st-between st-desk-top">
        <div className="st-row min-w-0">
          <Button
            variant="ghost"
            className="st-icon"
            aria-label={t("outline")}
            aria-pressed={outline}
            onClick={() => setOutline((shown) => !shown)}
            data-testid="study-outline"
          >
            <PanelLeft className="h-[18px] w-[18px]" aria-hidden />
          </Button>
          <BackLink
            href={mapPath(node.node_id, elsewhere)}
          >
            {elsewhere ? t("backToTrails") : trailTitle(desk.roadmap_title)}
          </BackLink>
        </div>
        <div className="st-row">
          <Button
            variant="quiet"
            aria-pressed={position.focus}
            aria-keyshortcuts="F"
            title={t("focusHint")}
            onClick={() => keep(where, { ...position, focus: !position.focus })}
            data-testid="study-focus"
          >
            {t(position.focus ? "focusOff" : "focusOn")}
            <Focus className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            aria-pressed={beside}
            onClick={() => setAssistant(beside ? null : "tutor")}
            data-testid="study-assistant"
          >
            {t("assistant")}
            <Sparkles className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="st-station">
        {outline && (
          <aside className="st-outline st-stack" aria-label={t("sections")}>
            <p className="studio-tag">{tBench(`short.${machineOf(desk.goal_id)}`)}</p>
            <h2 className="[overflow-wrap:anywhere]">{node.title}</h2>
            {node.checklist_total > 0 && (
              <>
                <ProgressBar
                  value={node.checklist_completed}
                  max={node.checklist_total}
                  label={t("itemsLabel")}
                />
                <p>{t("items", { done: node.checklist_completed, total: node.checklist_total })}</p>
              </>
            )}
            <nav aria-label={t("sections")} className="st-navsteps">
              {SECTIONS.map((section, index) => (
                <button
                  key={section}
                  type="button"
                  aria-current={position.section === section ? "step" : undefined}
                  onClick={() => go(section)}
                  data-testid={`study-tab-${section}`}
                >
                  <span aria-hidden>{two(index + 1)}</span>
                  {t(section)}
                </button>
              ))}
            </nav>
            {position.section !== "evidence" && (
              <ButtonLink href={validate} variant={beside ? "ghost" : "primary"}>
                {t("assess")}
                <Sparkles className="h-4 w-4" aria-hidden />
              </ButtonLink>
            )}
          </aside>
        )}

        <article className="st-reading st-stack">
          {desk.paused_by && (
            <p className="st-notice">{t("paused", { title: desk.paused_by.node_title })}</p>
          )}
          {node.status === "bloqueado" && <p className="st-notice">{t("locked")}</p>}
          {unsaved && (
            <p role="status" className="st-notice text-warning">
              {t("positionFailed")}
            </p>
          )}
          <p className="studio-tag">
            {two(step + 1)} / {t(position.section)}
          </p>
          <h1 ref={heading} tabIndex={-1} className="outline-none [overflow-wrap:anywhere]">
            {headings[position.section]}
          </h1>
          <div className="st-stack" data-testid={`study-${position.section}`}>
            {position.section === "practice" && (
              <Practice desk={desk} unmarked={unmarked} onToggle={toggle} onRecord={() => turn("evidence")} />
            )}
            {position.section === "concepts" && <Concepts desk={desk} />}
            {position.section === "references" && (
              <References
                desk={desk}
                last={position.reference_id}
                unmarked={unmarked}
                onToggle={toggle}
              />
            )}
            {/* Stays mounted, so an unsaved draft survives a look at another section. */}
            <div hidden={position.section !== "evidence"}>
              <EvidencePanel
                key={`${roadmapId}/${node.node_id}`}
                nodeId={node.node_id}
                roadmapId={roadmapId}
                quiet={beside}
                onDiscuss={(id) => {
                  setDiscussed(id);
                  setAssistant("tutor");
                }}
              />
            </div>
          </div>
          <div className="st-between st-bottom">
            {previous ? (
              <Button variant="quiet" onClick={() => turn(previous)} data-testid="study-previous">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t("previous", { section: t(previous) })}
              </Button>
            ) : (
              <span />
            )}
            {next ? (
              <Button variant="ghost" onClick={() => turn(next)} data-testid="study-next">
                {t("next", { section: t(next) })}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            ) : (
              <ButtonLink href={validate} variant="ghost">
                {t("assess")}
                <Sparkles className="h-4 w-4" aria-hidden />
              </ButtonLink>
            )}
          </div>
        </article>

        <AssistantDrawer
          docked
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
      </div>
    </main>
  );
}

type Toggle = (
  type: "task" | "reference",
  item: RoadmapChecklistItem,
  done: boolean,
) => Promise<void>;

function Unmarked() {
  const t = useTranslations("study");
  return (
    <p role="alert" className="text-danger">
      {t("markFailed")}
    </p>
  );
}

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
    <span className="st-tick">
      <input
        type="checkbox"
        aria-label={`${label}: ${item.title ?? item.outcome ?? ""}`}
        checked={item.done}
        disabled={pending}
        onChange={(event) => {
          setPending(true);
          void onToggle(type, item, event.target.checked).finally(() => setPending(false));
        }}
        data-testid={`study-done-${item.id}`}
      />
      <Check className="h-4 w-4" aria-hidden />
    </span>
  );
}

function Practice({
  desk,
  unmarked,
  onToggle,
  onRecord,
}: {
  desk: StudyDesk;
  unmarked: string | null;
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
    <>
      {situation && <p className="st-lead">{situation}</p>}
      {desk.goal_id && <MiniBench goalId={desk.goal_id} />}
      <h2>{t("tasks")}</h2>
      {node.tasks.length === 0 ? (
        <p data-testid="study-own-exercise">
          {t("ownExercise", { goal: node.outcomes[0] ?? node.title })}
        </p>
      ) : (
        <ul>
          {node.tasks.map((task) => (
            <li key={task.id} className="st-check">
              <DoneBox type="task" item={task} label={t("taskDone")} onToggle={onToggle} />
              <div>
                <strong>{task.title ?? task.outcome}</strong>
                {task.title && task.outcome && task.outcome !== task.title && <p>{task.outcome}</p>}
                {task.evidence_prompt && <p>{t("taskShow", { prompt: task.evidence_prompt })}</p>}
                {unmarked === task.id && <Unmarked />}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="st-row">
        <Button variant="ghost" onClick={onRecord}>
          {t("record")}
          <PenLine className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      {lab && (
        <section className="st-panel st-stack items-start" data-testid="study-lab">
          <div>
            <h2>{t("lab", { title: lab.title })}</h2>
            <p className="mt-1">{t("labNote")}</p>
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setLabFailed(false);
              void downloadFundamentalsLab(lab.goal_id, lab.section_id).catch(() =>
                setLabFailed(true),
              );
            }}
          >
            {t("labDownload")}
            <Download className="h-4 w-4" aria-hidden />
          </Button>
          {labFailed && (
            <p role="alert" className="text-danger">
              {t("labFailed")}
            </p>
          )}
        </section>
      )}
      {desk.active && node.status !== "bloqueado" && (
        <details data-testid="study-editor">
          <summary className="cursor-pointer text-[15px] font-medium">{t("editor")}</summary>
          <p className="mt-3">{t("editorNote")}</p>
          <p className="mt-3 rounded-md border border-border bg-surface p-3 text-sm text-text-primary">
            {prompt}
          </p>
          <div className="st-row mt-3">
            <Button
              variant="ghost"
              onClick={() =>
                void navigator.clipboard
                  .writeText(prompt)
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false))
              }
            >
              {t(copied ? "copied" : "copy")}
            </Button>
            <ButtonLink href="/coding-agent" variant="quiet">
              {t("editorManage")}
            </ButtonLink>
          </div>
        </details>
      )}
    </>
  );
}

function Concepts({ desk }: { desk: StudyDesk }) {
  const t = useTranslations("study");
  const { node, chapters } = desk;
  const back = nodeQuery(node.node_id, desk.roadmap_id);
  const goalId = desk.goal_id ?? chapters[0]?.goal_id;
  return (
    <>
      {node.description && <p className="st-lead">{node.description}</p>}
      {node.outcomes.length > 0 && (
        <>
          <h2>{t("outcomes")}</h2>
          <ul className="list-disc space-y-2 pl-5 leading-7 text-text-secondary">
            {node.outcomes.map((outcome) => (
              <li key={outcome}>{outcome}</li>
            ))}
          </ul>
        </>
      )}
      <h2>{t("chapters")}</h2>
      {chapters.length === 0 ? (
        <p>{t("noChapters")}</p>
      ) : (
        <ul data-testid="study-chapters">
          {chapters.map((chapter) => (
            <li key={chapter.section_id} className="st-check">
              <Link
                href={`${fundamentalsPath(chapter.goal_id)}?${back}#${chapter.section_id}`}
                className="st-check-link"
              >
                {chapter.title}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {goalId && (
        <ButtonLink
          href={`${fundamentalsPath(goalId)}?${back}`}
          variant="ghost"
          className="self-start"
        >
          {t("fullGuide")}
          <BookOpen className="h-4 w-4" aria-hidden />
        </ButtonLink>
      )}
    </>
  );
}

function References({
  desk,
  last,
  unmarked,
  onToggle,
}: {
  desk: StudyDesk;
  last?: string | null;
  unmarked: string | null;
  onToggle: Toggle;
}) {
  const t = useTranslations("study");
  const { node } = desk;
  if (node.references.length === 0) return <p>{t("noReferences")}</p>;
  return (
    <>
      <p className="st-lead">{t("referencesNote")}</p>
      <ul>
        {node.references.map((reference) => (
          <li key={reference.id} className="st-check">
            <DoneBox
              type="reference"
              item={reference}
              label={t("markStudied")}
              onToggle={onToggle}
            />
            <div>
              {reference.url ? (
                <Link
                  href={buildReferenceViewerHref(node.node_id, reference.id, {
                    roadmapId: desk.roadmap_id,
                    fromStudy: true,
                  })}
                  className="st-check-link"
                >
                  {reference.title ?? reference.url}
                  <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden />
                </Link>
              ) : (
                <strong>{reference.title}</strong>
              )}
              {reference.id === last && (
                <p data-testid="study-last-reference">{t("lastReference")}</p>
              )}
              {unmarked === reference.id && <Unmarked />}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
