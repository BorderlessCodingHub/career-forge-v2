"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui";
import { InlineConfirm } from "@/components/ui/InlineConfirm";
import { deleteStudyEvidence, listStudyEvidence, saveStudyEvidence } from "@/lib/api-client";
import type { EvidenceDraft, EvidenceKind, StudyEvidence } from "@/types/contracts";

const KINDS: EvidenceKind[] = ["explanation", "code", "result", "link"];
const BLANK: EvidenceDraft = { kind: "explanation", title: "", body: "" };
const FIELD =
  "mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-primary";

type EvidencePanelProps = {
  nodeId: string;
  roadmapId?: string | null;
  onDiscuss: (evidenceId: string) => void;
};

/** Her own notes on what she built. Nothing leaves here unless she picks it. */
export function EvidencePanel({ nodeId, roadmapId = null, onDiscuss }: EvidencePanelProps) {
  const t = useTranslations("study");
  const [items, setItems] = useState<StudyEvidence[]>([]);
  const [previous, setPrevious] = useState<StudyEvidence[]>([]);
  const [draft, setDraft] = useState<EvidenceDraft>(BLANK);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<
    "evidenceFailed" | "evidenceLoadFailed" | "removeFailed" | "saved" | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    void listStudyEvidence(nodeId, roadmapId)
      .then((next) => {
        if (cancelled) return;
        setItems(next.evidence);
        setPrevious(next.previous);
      })
      .catch(() => {
        if (!cancelled) setNotice("evidenceLoadFailed");
      });
    return () => {
      cancelled = true;
    };
  }, [nodeId, roadmapId]);

  function reset() {
    setEditing(null);
    setDraft(BLANK);
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      const saved = await saveStudyEvidence(
        { node_id: nodeId, roadmap_id: roadmapId },
        draft,
        editing,
      );
      const replaced = (current: StudyEvidence[]) =>
        current.map((item) => (item.id === saved.id ? saved : item));
      setItems((current) => (editing ? replaced(current) : [...current, saved]));
      setPrevious(replaced);
      reset();
      setNotice("saved");
    } catch {
      setNotice("evidenceFailed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setNotice(null);
    try {
      await deleteStudyEvidence(id);
      const kept = (current: StudyEvidence[]) => current.filter((item) => item.id !== id);
      setItems(kept);
      setPrevious(kept);
      if (editing === id) reset();
      setRemoving(null);
    } catch {
      setNotice("removeFailed");
    } finally {
      setBusy(false);
    }
  }

  const card = (item: StudyEvidence, earlier = false) => (
      <li key={item.id} className="rounded-md border border-border bg-surface p-4">
        <p className="text-xs text-text-secondary">{t(`kinds.${item.kind}`)}</p>
        {item.title && <h3 className="font-semibold text-text-primary">{item.title}</h3>}
        {item.kind === "link" ? (
          <a
            href={item.body}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 block text-sm text-text-primary underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {item.body}
          </a>
        ) : (
          <p
            className={`mt-1 max-h-60 overflow-auto whitespace-pre-wrap text-sm text-text-secondary [overflow-wrap:anywhere] ${
              item.kind === "explanation" ? "" : "font-mono"
            }`}
          >
            {item.body}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-4 text-sm font-medium text-text-secondary">
          {!earlier && (
            <button
              type="button"
              className="underline underline-offset-4 hover:text-text-primary"
              onClick={() => onDiscuss(item.id)}
            >
              {t("discuss")}
            </button>
          )}
          <button
            type="button"
            className="underline underline-offset-4 hover:text-text-primary"
            onClick={() => {
              setEditing(item.id);
              setDraft({ kind: item.kind, title: item.title, body: item.body });
              setNotice(null);
            }}
          >
            {t("edit")}
          </button>
          <button
            type="button"
            className="underline underline-offset-4 hover:text-text-primary"
            onClick={() => setRemoving(item.id)}
          >
            {t("remove")}
          </button>
        </div>
        {removing === item.id && (
          <InlineConfirm
            prompt={t("removePrompt")}
            cancelLabel={t("cancel")}
            confirmLabel={t("removeConfirm")}
            busy={busy}
            onCancel={() => setRemoving(null)}
            onConfirm={() => void remove(item.id)}
          />
        )}
      </li>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-text-primary">{t("evidenceTitle")}</h2>
        <p className="mt-2 text-sm leading-6 text-text-secondary">{t("evidenceNote")}</p>
      </div>

      {items.length > 0 && (
        <ul className="space-y-3" data-testid="evidence-list">
          {items.map((item) => card(item))}
        </ul>
      )}

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="block text-sm text-text-secondary">
          {t("kind")}
          <select
            className={FIELD}
            value={draft.kind}
            onChange={(event) =>
              setDraft({ ...draft, kind: event.target.value as EvidenceKind })
            }
          >
            {KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`kinds.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-text-secondary">
          {t("evidenceName")}
          <input
            className={FIELD}
            maxLength={160}
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        </label>
        <label className="block text-sm text-text-secondary">
          {t(draft.kind === "link" ? "evidenceLink" : "evidenceBody")}
          {draft.kind === "link" ? (
            <input
              type="url"
              required
              pattern="https?://.+"
              placeholder="https://"
              className={FIELD}
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              data-testid="evidence-body"
            />
          ) : (
            <textarea
              required
              rows={7}
              maxLength={20000}
              className={`${FIELD} ${draft.kind === "explanation" ? "" : "font-mono"}`}
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              data-testid="evidence-body"
            />
          )}
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || !draft.body.trim()} data-testid="evidence-save">
            {busy ? t("saving") : t(editing ? "saveEdit" : "save")}
          </Button>
          {editing && (
            <Button type="button" variant="ghost" onClick={reset}>
              {t("cancel")}
            </Button>
          )}
        </div>
        {notice && (
          <p
            role={notice === "saved" ? "status" : "alert"}
            className={`text-sm ${notice === "saved" ? "text-text-secondary" : "text-danger"}`}
          >
            {t(notice)}
          </p>
        )}
      </form>

      {previous.length > 0 && (
        <section data-testid="evidence-previous">
          <h2 className="text-lg font-semibold text-text-primary">{t("evidenceEarlier")}</h2>
          <p className="mt-1 text-sm text-text-secondary">{t("evidenceEarlierNote")}</p>
          <ul className="mt-3 space-y-3">{previous.map((item) => card(item, true))}</ul>
        </section>
      )}
    </div>
  );
}
